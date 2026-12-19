import { mkdirSync } from "node:fs";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection, Model } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { systemRealClock } from "#src/shared/clock/business-clock";
import { connectMongo } from "#src/shared/db/connect-mongo";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { describeSizes, readCollectionStats } from "./load/index-sizes";
import { insertSyntheticReferences } from "./load/insert-references";
import { APPLICATION_DATABASE, resolveLoadDatabase } from "./load/load-database";
import { measureQuery, type QueryReport } from "./load/run-queries";
import { buildTypicalQueries, type TypicalQuery } from "./load/typical-queries";
import { createRandomSource, createVocabulary } from "./load/vocabulary";

const REFERENCE_COUNT = 1_000_000;
const BATCH_SIZE = 10_000;
const CONCURRENT_BATCHES = 4;
const VOCABULARY_SEED = 20260630;
const YEAR_SEED = 7;
const PROGRESS_STEP = 100_000;

async function startServer(): Promise<{ url: string; stop: () => Promise<void> }> {
  if (process.env.MONGO_URL) {
    return { url: process.env.MONGO_URL, stop: () => Promise.resolve() };
  }
  const dbPath = path.resolve(__dirname, "../../.tmp/load-mongod");
  mkdirSync(dbPath, { recursive: true });
  const server = await MongoMemoryServer.create({ instance: { dbPath } });
  return { url: server.getUri(), stop: () => server.stop({ doCleanup: false }).then(() => undefined) };
}

function describeReport({ query, summary, boundsKey, verdict, hitMaxTime }: QueryReport): string[] {
  return [
    `${query.name}: ${verdict.status}${verdict.reasons.map((reason) => ` (${reason})`).join("")}`,
    `  filters: ${JSON.stringify(query.filters)}${query.secondPage ? " (second page)" : ""}`,
    `  winning index: ${summary.indexName}`,
    `  first key bounds: ${boundsKey} (expected ${query.driverKey})`,
    `  nReturned ${String(summary.nReturned)}, totalKeysExamined ${String(summary.totalKeysExamined)}, totalDocsExamined ${String(summary.totalDocsExamined)}, executionTimeMillis ${String(summary.executionTimeMillis)}`,
    ...(hitMaxTime ? ["  maxTimeMS expired: numbers come from a run without the limit"] : []),
  ];
}

async function describeQuery(model: Model<ReferenceRecord>, query: TypicalQuery): Promise<string> {
  try {
    return describeReport(await measureQuery(model, query)).join("\n");
  } catch (error) {
    return `${query.name}: error (${error instanceof Error ? error.message : "unknown"})`;
  }
}

async function loadReferences(connection: Connection): Promise<void> {
  const model = connection.model<ReferenceRecord>(REFERENCE_MODEL);
  await model.collection.drop().catch(() => undefined);
  const startedAt = performance.now();
  await insertSyntheticReferences(model, {
    total: REFERENCE_COUNT,
    batchSize: BATCH_SIZE,
    concurrentBatches: CONCURRENT_BATCHES,
    vocabulary: createVocabulary(VOCABULARY_SEED),
    yearRandom: createRandomSource(YEAR_SEED),
    loadedAt: systemRealClock.now(),
    onBatchInserted: (insertedSoFar) => {
      if (insertedSoFar % PROGRESS_STEP < BATCH_SIZE * CONCURRENT_BATCHES) {
        console.error(`inserted ${String(insertedSoFar)}`);
      }
    },
  });
  console.log(`loaded ${String(REFERENCE_COUNT)} references in ${String(Math.round(performance.now() - startedAt))} ms`);
  const indexingStartedAt = performance.now();
  await syncAllIndexes(connection);
  console.log(`built the indexes in ${String(Math.round(performance.now() - indexingStartedAt))} ms`);
}

async function main(): Promise<void> {
  const database = resolveLoadDatabase(process.argv.slice(2), APPLICATION_DATABASE);
  const server = await startServer();
  const serverConnection = await connectMongo(server.url);
  const connection = serverConnection.useDb(database);
  registerModels(connection);
  try {
    console.log(`database: ${database}`);
    await loadReferences(connection);
    const model = connection.model<ReferenceRecord>(REFERENCE_MODEL);
    for (const query of buildTypicalQueries(createVocabulary(VOCABULARY_SEED))) {
      console.log(await describeQuery(model, query));
    }
    console.log(describeSizes(await readCollectionStats(connection, model.collection.name)).join("\n"));
  } finally {
    await serverConnection.close();
    await server.stop();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
