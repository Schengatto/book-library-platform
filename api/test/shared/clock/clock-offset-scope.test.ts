import type { RealClock } from "#src/shared/clock/business-clock";
import { currentClockOffsetMs, runWithClockOffset } from "#src/shared/clock/clock-offset-scope";
import { createScopedBusinessClock } from "#src/shared/clock/scoped-business-clock";

const TWO_DAYS_MS = 172_800_000;

describe("clock offset scope", () => {
  const realClock: RealClock = { now: () => new Date("2026-12-19T10:00:00Z") };

  const readAfterDelay = async (): Promise<number> => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return currentClockOffsetMs();
  };

  it("throws when the offset is read outside a scope", () => {
    expect(() => currentClockOffsetMs()).toThrow("Business time read outside a request or a job run");
  });

  it("keeps the offset across asynchronous steps inside the scope", async () => {
    await runWithClockOffset(5, async () => {
      await Promise.resolve();

      expect(currentClockOffsetMs()).toBe(5);
    });
  });

  it("gives each concurrent scope its own offset", async () => {
    const offsets = await Promise.all([runWithClockOffset(1, readAfterDelay), runWithClockOffset(2, readAfterDelay)]);

    expect(offsets).toEqual([1, 2]);
  });

  it("does not leak the offset after the scope ends", async () => {
    await runWithClockOffset(7, () => Promise.resolve());

    expect(() => currentClockOffsetMs()).toThrow();
  });

  it("adds the scoped offset to the real clock", () => {
    const businessTime = runWithClockOffset(TWO_DAYS_MS, () => createScopedBusinessClock(realClock).now().toISOString());

    expect(businessTime).toBe("2026-12-21T10:00:00.000Z");
  });

  it("throws when the scoped business clock is read outside a scope", () => {
    expect(() => createScopedBusinessClock(realClock).now()).toThrow("Business time read outside");
  });
});
