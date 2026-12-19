import { Types, type Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createHold, type CreateHoldInput } from "#src/modules/circulation/application/create-hold";
import { HoldRefused } from "#src/modules/circulation/application/hold-refused";
import { WALLET_TRANSACTION_MODEL } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import {
  FIXTURE_NOW,
  createMemberFixture,
  createReferenceFixture,
} from "../../../support/circulation-fixtures";
import { fundMember } from "../../../support/fund-member";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("createHold", () => {
  let database: TestDatabase;
  let connection: Connection;

  const hold = (input: Partial<CreateHoldInput> & Pick<CreateHoldInput, "memberId" | "referenceId">) =>
    connection.transaction((session) => createHold(connection, session, { source: "ONLINE", now: FIXTURE_NOW, ...input }));

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("stores an active HELD borrowing with the snapshot of the reference and a 48 hour expiry", async () => {
    const memberId = new Types.ObjectId(await createMemberFixture(connection));
    const referenceId = new Types.ObjectId(await createReferenceFixture(connection, { title: "Dune", author: "Frank Herbert" }));

    const borrowing = await hold({ memberId, referenceId });

    expect(borrowing).toMatchObject({
      memberId,
      referenceId,
      title: "Dune",
      author: "Frank Herbert",
      status: "HELD",
      active: true,
      source: "ONLINE",
      heldAt: FIXTURE_NOW,
      holdExpiresAt: new Date("2027-03-03T10:00:00Z"),
      pickedUpAt: null,
      lateFeesCents: 0,
    });
  });

  it("keeps the source it is given", async () => {
    const memberId = new Types.ObjectId(await createMemberFixture(connection));
    const referenceId = new Types.ObjectId(await createReferenceFixture(connection));

    const borrowing = await hold({ memberId, referenceId, source: "WAITLIST" });

    expect(borrowing.source).toBe("WAITLIST");
  });

  it("carries the member standing read in the same transaction when the member update does not match", async () => {
    const memberId = new Types.ObjectId(await createMemberFixture(connection, { balanceCents: 200, commitments: 1 }));
    const referenceId = new Types.ObjectId(await createReferenceFixture(connection));

    const error: unknown = await hold({ memberId, referenceId }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(HoldRefused);
    expect(error).toMatchObject({
      refusal: { reason: "MEMBER_NOT_ELIGIBLE", standing: { commitments: 1, balanceCents: 200 } },
    });
  });

  it("rolls back the charge and the copy when the member has no email", async () => {
    const member = await connection
      .model(USER_MODEL)
      .create({ role: "MEMBER", email: null, passwordHash: null, commitments: 0, balanceCents: 0 });
    const memberId = new Types.ObjectId(member.id as string);
    await fundMember(connection, member.id as string, 1000, FIXTURE_NOW);
    const referenceId = new Types.ObjectId(await createReferenceFixture(connection));

    await expect(hold({ memberId, referenceId })).rejects.toThrow("A member without an email cannot place a hold");

    const stored = await connection.model(USER_MODEL).findById(memberId).lean();
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    expect(stored).toMatchObject({ commitments: 0, balanceCents: 1000 });
    expect(reference?.committed).toBe(0);
    expect(await connection.model(WALLET_TRANSACTION_MODEL).countDocuments({ memberId, type: "HOLD_FEE" })).toBe(0);
    await expectLedgerConsistent(connection);
  });
});
