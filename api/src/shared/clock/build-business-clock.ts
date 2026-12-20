import { createBusinessClock, type BusinessClock, type RealClock } from "./business-clock";
import { createScopedBusinessClock } from "./scoped-business-clock";

export function buildBusinessClock(featureTimeTravel: boolean, realClock: RealClock): BusinessClock {
  return featureTimeTravel ? createScopedBusinessClock(realClock) : createBusinessClock(realClock, 0);
}
