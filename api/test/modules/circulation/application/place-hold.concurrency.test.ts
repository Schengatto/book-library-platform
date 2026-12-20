import type { Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { createPlaceHold, type PlaceHold } from "#src/modules/circulation/application/place-hold";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { createLogger } from "#src/shared/logging/logger";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { expectLedgerConsistent } from "../../../support/ledger-check";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

describe("placeHold under concurrency", () => {
  let database: TestDatabase;
  let connection: Connection;
  let placeHold: PlaceHold;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
    placeHold = createPlaceHold({ connection, businessClock: new FakeClock(FIXTURE_NOW), logger: createLogger("silent") });
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("gives the only copy to one of 20 members and NO_COPY_AVAILABLE to the other 19", async () => {
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    const memberIds = await Promise.all(Array.from({ length: 20 }, () => createMemberFixture(connection)));

    const outcomes = await Promise.allSettled(memberIds.map((memberId) => placeHold(memberId, referenceId)));

    const refusals = outcomes.filter((outcome) => outcome.status === "rejected");
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
    expect(refusals).toHaveLength(19);
    for (const refusal of refusals) {
      expect(refusal.reason).toMatchObject({ code: "NO_COPY_AVAILABLE", status: 409 });
    }
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    expect(reference?.committed).toBe(1);
    await expectLedgerConsistent(connection);
  });

  it("gives one member 3 of 5 concurrent holds and LIMIT_REACHED to the other 2", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 2000 });
    const referenceIds = await Promise.all(Array.from({ length: 5 }, () => createReferenceFixture(connection)));

    const outcomes = await Promise.allSettled(referenceIds.map((referenceId) => placeHold(memberId, referenceId)));

    const refusals = outcomes.filter((outcome) => outcome.status === "rejected");
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(3);
    expect(refusals).toHaveLength(2);
    for (const refusal of refusals) {
      expect(refusal.reason).toMatchObject({ code: "LIMIT_REACHED", status: 409 });
    }
    const member = await connection.model<UserRecord>(USER_MODEL).findById(memberId).lean();
    expect(member).toMatchObject({ commitments: 3, balanceCents: 1100 });
    await expectLedgerConsistent(connection);
  });

  it("charges the fee only as many times as the balance covers and never overdraws", async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 700 });
    const referenceIds = await Promise.all(Array.from({ length: 5 }, () => createReferenceFixture(connection)));

    const outcomes = await Promise.allSettled(referenceIds.map((referenceId) => placeHold(memberId, referenceId)));

    const refusals = outcomes.filter((outcome) => outcome.status === "rejected");
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(2);
    for (const refusal of refusals) {
      expect(refusal.reason).toMatchObject({ code: "BALANCE_TOO_LOW", details: { reason: "BELOW_HOLD_FEE" } });
    }
    const member = await connection.model<UserRecord>(USER_MODEL).findById(memberId).lean();
    expect(member).toMatchObject({ commitments: 2, balanceCents: 100 });
    await expectLedgerConsistent(connection);
  });
});
