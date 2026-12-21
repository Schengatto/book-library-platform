import type { ImportRun } from "./imports-api";

export function completedRun(overrides: Partial<ImportRun>): ImportRun {
  return {
    id: "run-1",
    source: "seed",
    status: "COMPLETED",
    startedAt: "2026-12-20T20:20:11.120Z",
    finishedAt: "2026-12-20T20:21:02.874Z",
    recordsRead: 10000,
    inserted: 9998,
    existing: 0,
    skipped: 2,
    anomaliesByKind: {},
    ...overrides,
  };
}
