export const IMPORT_REFRESH_INTERVAL_MS = 5000;
export const IMPORT_REFRESH_WINDOW_MS = 60 * 60 * 1000;

interface PolledRun {
  status: string;
  startedAt: string;
}

function isRunningWithinWindow(run: PolledRun, now: number): boolean {
  return run.status === "RUNNING" && now - Date.parse(run.startedAt) < IMPORT_REFRESH_WINDOW_MS;
}

export function refreshWhileRunning(runs: readonly PolledRun[], now: number): number | false {
  return runs.some((run) => isRunningWithinWindow(run, now)) ? IMPORT_REFRESH_INTERVAL_MS : false;
}
