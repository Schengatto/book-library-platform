import { AsyncLocalStorage } from "node:async_hooks";

const offsetStorage = new AsyncLocalStorage<number>();

export function runWithClockOffset<T>(offsetMs: number, run: () => T): T {
  return offsetStorage.run(offsetMs, run);
}

export function currentClockOffsetMs(): number {
  const offsetMs = offsetStorage.getStore();
  if (offsetMs === undefined) {
    throw new Error("Business time read outside a request or a job run");
  }
  return offsetMs;
}
