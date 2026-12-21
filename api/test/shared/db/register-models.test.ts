import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";

describe("registerModels", () => {
  let replicaSet: MongoMemoryReplSet;
  let connection: Connection;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    connection = await connectMongo(replicaSet.getUri());
    registerModels(connection);
    registerModels(connection);
    await Promise.all(Object.values(connection.models).map((model) => model.createCollection()));
    await syncAllIndexes(connection);
  }, 120_000);

  afterAll(async () => {
    await connection.close();
    await replicaSet.stop();
  });

  async function indexesOf(collectionName: string) {
    return connection.collection(collectionName).indexes();
  }

  it("creates the reference indexes", async () => {
    const indexes = await indexesOf("references");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.isbn_1).toMatchObject({ unique: true });
    expect(byName.titlePrefixes_1_sortKey_1).toBeDefined();
    expect(byName.authorPrefixes_1_sortKey_1).toBeDefined();
    expect(byName.year_1_sortKey_1).toBeDefined();
    expect(byName.waitingCount_1).toMatchObject({ partialFilterExpression: { waitingCount: { $gt: 0 } } });
  });

  it("creates the import run and import anomaly indexes", async () => {
    const runIndexes = await indexesOf("importRuns");
    const anomalyIndexes = await indexesOf("importAnomalies");

    expect(runIndexes.map((index) => index.name)).toContain("startedAt_-1");
    expect(anomalyIndexes.map((index) => index.name)).toContain("runId_1_kind_1__id_1");
  });

  it("creates the user email index as unique and partial on string emails", async () => {
    const indexes = await indexesOf("users");

    expect(indexes.find((index) => index.name === "email_1")).toMatchObject({
      unique: true,
      partialFilterExpression: { email: { $type: "string" } },
    });
  });

  it("creates the session indexes with a TTL on expiresAt", async () => {
    const indexes = await indexesOf("sessions");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.tokenHash_1).toMatchObject({ unique: true });
    expect(byName.expiresAt_1).toMatchObject({ expireAfterSeconds: 0 });
    expect(byName.userId_1).toBeDefined();
  });

  it("creates the password reset indexes with a TTL on expiresAt", async () => {
    const indexes = await indexesOf("passwordResets");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.tokenHash_1).toMatchObject({ unique: true });
    expect(byName.expiresAt_1).toMatchObject({ expireAfterSeconds: 0 });
    expect(byName.userId_1).toMatchObject({ unique: true });
  });

  it("creates the waitlist indexes with the partial unique waiting index", async () => {
    const indexes = await indexesOf("waitlist");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.referenceId_1_memberId_1).toMatchObject({ unique: true, partialFilterExpression: { status: "WAITING" } });
    expect(byName.referenceId_1_status_1_joinedAt_1__id_1).toBeDefined();
    expect(byName.memberId_1_status_1).toBeDefined();
  });

  it("creates the email outbox indexes", async () => {
    const indexes = await indexesOf("emailOutbox");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.eventKey_1).toMatchObject({ unique: true });
    expect(byName.status_1_enqueuedAt_1).toBeDefined();
    expect(byName.status_1__id_1).toBeDefined();
  });

  it("creates the borrowing indexes with the partial unique active index", async () => {
    const indexes = await indexesOf("borrowings");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.memberId_1_referenceId_1).toMatchObject({ unique: true, partialFilterExpression: { active: true } });
    expect(byName.status_1_holdExpiresAt_1).toBeDefined();
    expect(byName.status_1_dueDate_1).toBeDefined();
    expect(byName.status_1_purchaseDay_1).toBeDefined();
    expect(byName["memberId_1_heldAt_-1__id_-1"]).toBeDefined();
    expect(byName.referenceId_1_status_1).toBeDefined();
    expect(byName["heldAt_-1__id_-1"]).toBeDefined();
  });

  it("creates the wallet transaction indexes", async () => {
    const indexes = await indexesOf("walletTransactions");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.idempotencyKey_1).toMatchObject({ unique: true });
    expect(byName["memberId_1_createdAt_-1"]).toBeDefined();
  });

  it("creates the payment indexes", async () => {
    const indexes = await indexesOf("payments");
    const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

    expect(byName.paymentId_1).toMatchObject({ unique: true });
  });

  it("registers the settings model on its own collection with the id index only", async () => {
    const indexes = await indexesOf("settings");

    expect(connection.models.Setting).toBeDefined();
    expect(indexes.map((index) => index.name)).toEqual(["_id_"]);
  });
});
