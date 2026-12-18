import { createBusinessClock, systemRealClock } from "../../../src/shared/clock/business-clock";
import { FakeClock } from "../../../src/shared/clock/fake-clock";

const startInstant = "2027-03-10T09:00:00Z";

describe("FakeClock", () => {
  it("advances by hours", () => {
    const clock = new FakeClock(new Date(startInstant));

    clock.advance({ hours: 49 });

    expect(clock.now().toISOString()).toBe("2027-03-12T10:00:00.000Z");
  });

  it("advances by days", () => {
    const clock = new FakeClock(new Date(startInstant));
    const before = clock.now().getTime();

    clock.advance({ days: 2 });

    expect(clock.now().getTime() - before).toBe(172_800_000);
  });

  it("sets an instant", () => {
    const clock = new FakeClock(new Date(startInstant));

    clock.set(new Date("2028-01-01T00:00:00Z"));

    expect(clock.now().toISOString()).toBe("2028-01-01T00:00:00.000Z");
  });

  it("returns a new Date each call", () => {
    const clock = new FakeClock(new Date(startInstant));

    clock.now().setUTCFullYear(1999);

    expect(clock.now().toISOString()).toBe("2027-03-10T09:00:00.000Z");
  });
});

describe("createBusinessClock", () => {
  const realClock = { now: () => new Date("2027-01-01T00:00:00Z") };

  it("shifts the real clock by the offset", () => {
    const clock = createBusinessClock(realClock, 2 * 86_400_000);

    expect(clock.now().toISOString()).toBe("2027-01-03T00:00:00.000Z");
  });

  it("follows the real clock with a zero offset", () => {
    expect(createBusinessClock(realClock, 0).now().toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("returns a new Date each call", () => {
    const clock = createBusinessClock(realClock, 0);

    clock.now().setUTCFullYear(1999);

    expect(clock.now().toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("systemRealClock", () => {
  it("returns the current instant", () => {
    const before = Date.now();
    const reading = systemRealClock.now().getTime();

    expect(reading).toBeGreaterThanOrEqual(before);
    expect(reading).toBeLessThanOrEqual(Date.now());
  });
});
