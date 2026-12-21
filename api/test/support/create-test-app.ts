import type { Express } from "express";
import { createApp, type AppDependencies } from "#src/app";

export function createTestApp(dependencies: AppDependencies): Express {
  return createApp({ ...dependencies, validateResponses: true });
}
