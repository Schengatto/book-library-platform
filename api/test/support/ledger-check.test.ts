import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Types, type Connection } from "mongoose";
import { USER_MODEL, type UserRecord } from "#src/modules/auth/user-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { fundMember } from "./fund-member";
import { expectLedgerConsistent } from "./ledger-check";

const FUNDING_INSTANT = new Date("2027-01-01T00:00:00Z");

describe("ledger check", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    await syncAllIndexes(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  beforeEach(async () => {
    await connection.dropDatabase();
    await syncAllIndexes(connection);
  });

  const createMember = async (balanceCents = 0) => {
    const member = await connection.model(USER_MODEL).create({ role: "MEMBER", email: "dora@example.com", balanceCents });
    return member.id as string;
  };

  it("fails when the balance differs from the sum of the transactions", async () => {
    await createMember(250);

    await expect(expectLedgerConsistent(connection)).rejects.toThrow("differs from the ledger sum");
  });

  it("passes after fundMember moves the balance and the ledger together", async () => {
    const memberId = await createMember();
    await fundMember(connection, memberId, 1000, FUNDING_INSTANT);
    await fundMember(connection, memberId, -140, FUNDING_INSTANT);

    await expectLedgerConsistent(connection);

    const member = await connection.model<UserRecord>(USER_MODEL).findById(memberId).lean().exec();
    expect(member?.balanceCents).toBe(860);
  });

  it("fails when the last balanceAfterCents differs from the balance", async () => {
    const memberId = await createMember();
    await fundMember(connection, memberId, 500, FUNDING_INSTANT);
    await connection.model(USER_MODEL).updateOne({ _id: memberId }, { $inc: { balanceCents: -100 } });
    await connection.collection("walletTransactions").insertOne({
      memberId: new Types.ObjectId(memberId),
      type: "LATE_FEE",
      amountCents: -100,
      balanceAfterCents: 999,
      idempotencyKey: "late-fee:b1:2027-03-10",
      cause: { kind: "BORROWING", id: "b1", day: "2027-03-10" },
      createdAt: new Date("2027-03-10T10:00:00Z"),
    });

    await expect(expectLedgerConsistent(connection)).rejects.toThrow("differs from the last balanceAfterCents");
  });

  it("writes no transaction for a zero amount", async () => {
    const memberId = await createMember();

    await fundMember(connection, memberId, 0, FUNDING_INSTANT);

    expect(await connection.collection("walletTransactions").countDocuments()).toBe(0);
  });
});
