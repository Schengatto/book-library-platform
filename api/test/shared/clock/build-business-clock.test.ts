import type { RealClock } from "#src/shared/clock/business-clock";
import { buildBusinessClock } from "#src/shared/clock/build-business-clock";
import { runWithClockOffset } from "#src/shared/clock/clock-offset-scope";

describe("buildBusinessClock", () => {
  const realClock: RealClock = { now: () => new Date("2026-12-19T10:00:00Z") };

  it("returns the real time without any scope when time travel is off", () => {
    expect(buildBusinessClock(false, realClock).now().toISOString()).toBe("2026-12-19T10:00:00.000Z");
  });

  it("ignores a scope offset when time travel is off", () => {
    const businessTime = runWithClockOffset(3_600_000, () => buildBusinessClock(false, realClock).now().toISOString());

    expect(businessTime).toBe("2026-12-19T10:00:00.000Z");
  });

  it("requires a scope when time travel is on", () => {
    expect(() => buildBusinessClock(true, realClock).now()).toThrow("Business time read outside a request or a job run");
  });

  it("adds the scope offset when time travel is on", () => {
    const businessTime = runWithClockOffset(3_600_000, () => buildBusinessClock(true, realClock).now().toISOString());

    expect(businessTime).toBe("2026-12-19T11:00:00.000Z");
  });
});
