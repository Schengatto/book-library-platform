import { createLogger } from "#src/shared/logging/logger";
import type { Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { releaseCopy } from "#src/modules/circulation/application/release-copy";
import type { ReleaseStatus } from "#src/modules/circulation/domain/borrowing-status";
import { BORROWING_MODEL, type StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FIXTURE_NOW, createMemberFixture, createReferenceFixture } from "../../../support/circulation-fixtures";
import { placeHoldFixture } from "../../../support/hold-fixtures";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const HOLD_LIFETIME_MS = 48 * 3_600_000;

describe("releaseCopy", () => {
  let database: TestDatabase;
  let connection: Connection;

  const release = (borrowing: StoredBorrowing, newStatus: ReleaseStatus, now: Date) =>
    connection.transaction((session) => releaseCopy({ connection, logger: createLogger("silent") }, session, borrowing, newStatus, now));

  const heldBorrowing = async () => {
    const memberId = await createMemberFixture(connection, { balanceCents: 1000 });
    const referenceId = await createReferenceFixture(connection, { copies: 1 });
    const borrowing = await placeHoldFixture(connection, memberId, referenceId);
    return { memberId, referenceId, borrowing };
  };

  const countersOf = async (memberId: string, referenceId: string) => {
    const member = await connection.model<UserRecord>(USER_MODEL).findById(memberId).lean();
    const reference = await connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(referenceId).lean();
    return { commitments: member?.commitments, committed: reference?.committed };
  };

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("cancels a hold before its expiry, closes it and gives the copy and the commitment back", async () => {
    const { memberId, referenceId, borrowing } = await heldBorrowing();
    const cancelledAt = new Date(FIXTURE_NOW.getTime() + HOLD_LIFETIME_MS - 1000);

    const member = await release(borrowing, "CANCELLED", cancelledAt);

    const stored = await connection.model(BORROWING_MODEL).findById(borrowing._id).lean();
    expect(member).toMatchObject({ balanceCents: 700 });
    expect(stored).toMatchObject({ status: "CANCELLED", active: false, closedAt: cancelledAt });
    expect(await countersOf(memberId, referenceId)).toEqual({ commitments: 0, committed: 0 });
  });

  it("lets exactly one of two concurrent releases win", async () => {
    const { memberId, referenceId, borrowing } = await heldBorrowing();
    const cancelledAt = new Date(FIXTURE_NOW.getTime() + 1000);

    const results = await Promise.all([
      release(borrowing, "CANCELLED", cancelledAt),
      release(borrowing, "CANCELLED", cancelledAt),
    ]);

    expect(results.filter((member) => member !== null)).toHaveLength(1);
    expect(await countersOf(memberId, referenceId)).toEqual({ commitments: 0, committed: 0 });
  });
});
