import type { BusinessClock, RealClock } from "./business-clock";
import { currentClockOffsetMs } from "./clock-offset-scope";

export function createScopedBusinessClock(realClock: RealClock): BusinessClock {
  return {
    now: () => new Date(realClock.now().getTime() + currentClockOffsetMs()),
  };
}
