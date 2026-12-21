import type { Express } from "express";
import { createApp, type AppDependencies } from "#src/app";
import { InMemoryJobQueue } from "#src/shared/queue/in-memory-job-queue";

export type TestAppDependencies = Omit<AppDependencies, "jobQueue"> & Partial<Pick<AppDependencies, "jobQueue">>;

export function createTestApp(dependencies: TestAppDependencies): Express {
  return createApp({ jobQueue: new InMemoryJobQueue(), ...dependencies, validateResponses: true });
}
