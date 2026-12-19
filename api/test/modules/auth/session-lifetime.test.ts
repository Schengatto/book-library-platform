import { computeExpiresAt, needsRefresh } from "#src/modules/auth/session-lifetime";

const DAY = 86_400_000;
const addMs = (date: Date, milliseconds: number) => new Date(date.getTime() + milliseconds);
const t0 = new Date("2027-03-01T10:00:00Z");

describe("computeExpiresAt", () => {
  it("slides 7 days from the last use", () => {
    expect(computeExpiresAt(t0, t0)).toEqual(addMs(t0, 7 * DAY));
    expect(computeExpiresAt(t0, addMs(t0, 10 * DAY))).toEqual(addMs(t0, 17 * DAY));
  });

  it("never goes past 30 days from the login", () => {
    expect(computeExpiresAt(t0, addMs(t0, 28 * DAY))).toEqual(addMs(t0, 30 * DAY));
    expect(computeExpiresAt(t0, addMs(t0, 29 * DAY))).toEqual(addMs(t0, 30 * DAY));
  });
});

describe("needsRefresh", () => {
  it("refreshes only when the last use is a minute old or more", () => {
    expect(needsRefresh(t0, addMs(t0, 59_000))).toBe(false);
    expect(needsRefresh(t0, addMs(t0, 60_000))).toBe(true);
  });
});
