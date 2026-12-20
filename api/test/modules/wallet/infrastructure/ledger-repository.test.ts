import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Types, type Connection } from "mongoose";
import { holdFeeKey, topUpKey } from "#src/modules/wallet/domain/idempotency-keys";
import * as ledgerModule from "#src/modules/wallet/infrastructure/ledger-repository";
import { createLedgerRepository } from "#src/modules/wallet/infrastructure/ledger-repository";
import type { WalletTransactionRecord } from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

describe("ledger repository", () => {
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

  const buildTransaction = (memberId: Types.ObjectId, overrides: Partial<WalletTransactionRecord> = {}): WalletTransactionRecord => ({
    memberId,
    type: "TOP_UP",
    amountCents: 1000,
    balanceAfterCents: 1000,
    idempotencyKey: topUpKey(new Types.ObjectId().toHexString()),
    cause: { kind: "PAYMENT", id: "p1" },
    createdAt: new Date("2027-03-10T10:00:00Z"),
    ...overrides,
  });

  const insertInTransaction = (input: WalletTransactionRecord) =>
    connection.transaction((session) => createLedgerRepository(connection).insertTransaction(session, input));

  it("exposes insert and read only", () => {
    expect(Object.keys(ledgerModule)).toEqual(["createLedgerRepository"]);
    expect(Object.keys(createLedgerRepository(connection)).sort()).toEqual(["insertTransaction", "insertTransactions", "listForMember"]);
  });

  it("returns the stored transaction with its id", async () => {
    const memberId = new Types.ObjectId();

    const stored = await insertInTransaction(buildTransaction(memberId));

    expect(stored).toMatchObject({ memberId, type: "TOP_UP", amountCents: 1000, cause: { kind: "PAYMENT", id: "p1" } });
    expect(stored._id).toBeInstanceOf(Types.ObjectId);
  });

  it("lists only the transactions of the member in time order", async () => {
    const memberId = new Types.ObjectId();
    const later = buildTransaction(memberId, { amountCents: -300, balanceAfterCents: 700, type: "HOLD_FEE", idempotencyKey: holdFeeKey("b1"), createdAt: new Date("2027-03-11T10:00:00Z") });
    await insertInTransaction(later);
    await insertInTransaction(buildTransaction(memberId));
    await insertInTransaction(buildTransaction(new Types.ObjectId()));

    const listed = await createLedgerRepository(connection).listForMember(memberId);

    expect(listed.map((transaction) => transaction.type)).toEqual(["TOP_UP", "HOLD_FEE"]);
  });

  it("inserts several transactions in one call", async () => {
    const memberId = new Types.ObjectId();
    const rows = [holdFeeKey("c1"), holdFeeKey("c2")].map((idempotencyKey) =>
      buildTransaction(memberId, { idempotencyKey }),
    );

    await connection.transaction((session) => createLedgerRepository(connection).insertTransactions(session, rows));

    expect(await createLedgerRepository(connection).listForMember(memberId)).toHaveLength(2);
  });

  it("refuses a second transaction with the same idempotency key", async () => {
    const input = buildTransaction(new Types.ObjectId(), { idempotencyKey: holdFeeKey("b2") });
    await insertInTransaction(input);

    const failure: unknown = await insertInTransaction(input).catch((error: unknown) => error);

    expect(isDuplicateKeyError(failure)).toBe(true);
  });

  it("creates the idempotency and member history indexes", async () => {
    const indexes = await connection.collection("walletTransactions").indexes();
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.idempotencyKey_1).toMatchObject({ unique: true });
    expect(byName["memberId_1_createdAt_-1"]).toBeDefined();
  });
});
