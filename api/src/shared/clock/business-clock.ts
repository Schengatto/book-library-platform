export interface BusinessClock {
  now(): Date;
}

export interface RealClock {
  now(): Date;
}

export const systemRealClock: RealClock = {
  now: () => new Date(),
};

export function createBusinessClock(realClock: RealClock, offsetMs: number): BusinessClock {
  return {
    now: () => new Date(realClock.now().getTime() + offsetMs),
  };
}
