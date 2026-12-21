import { describe, expect, it } from "vitest";
import { IMPORT_REFRESH_INTERVAL_MS, IMPORT_REFRESH_WINDOW_MS, refreshWhileRunning } from "./import-polling";

describe("refreshWhileRunning", () => {
  const startedAt = "2026-12-20T20:00:00.000Z";
  const startedAtMs = Date.parse(startedAt);

  it("refreshes while a run is running inside the window", () => {
    expect(refreshWhileRunning([{ status: "RUNNING", startedAt }], startedAtMs + IMPORT_REFRESH_WINDOW_MS - 1)).toBe(
      IMPORT_REFRESH_INTERVAL_MS,
    );
  });

  it("stops refreshing a run that is still running one hour after its start", () => {
    expect(refreshWhileRunning([{ status: "RUNNING", startedAt }], startedAtMs + IMPORT_REFRESH_WINDOW_MS)).toBe(false);
  });

  it("does not refresh runs that are finished", () => {
    expect(
      refreshWhileRunning(
        [
          { status: "COMPLETED", startedAt },
          { status: "ABORTED", startedAt },
        ],
        startedAtMs,
      ),
    ).toBe(false);
  });

  it("refreshes when only one of the runs is running inside the window", () => {
    const crashed = { status: "RUNNING", startedAt: "2026-12-19T20:00:00.000Z" };

    expect(refreshWhileRunning([crashed, { status: "RUNNING", startedAt }], startedAtMs)).toBe(IMPORT_REFRESH_INTERVAL_MS);
  });

  it("does not refresh without runs", () => {
    expect(refreshWhileRunning([], startedAtMs)).toBe(false);
  });
});
