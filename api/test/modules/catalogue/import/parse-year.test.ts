import { parseYear } from "#src/modules/catalogue/import/parse-year";
import { brusselsYear } from "#src/shared/brussels-time";
import { FakeClock } from "#src/shared/clock/fake-clock";

const clock = new FakeClock(new Date("2026-06-15T10:00:00Z"));
const currentYear = brusselsYear(clock.now());

describe("parseYear", () => {
  it.each([
    ["1994", 1994],
    [" 1994 ", 1994],
    ["1000", 1000],
    [String(currentYear), currentYear],
  ])("reads %j as the year %i", (raw, year) => {
    expect(parseYear(raw, currentYear)).toEqual({ year, invalidRaw: null });
  });

  it.each([[""], ["   "], ["0"]])("treats %j as an unknown year without an anomaly", (raw) => {
    expect(parseYear(raw, currentYear)).toEqual({ year: null, invalidRaw: null });
  });

  it.each([["19x4"], ["1999-2001"], ["12345678901234567890"], ["-5"], ["19.5"]])(
    "returns a null year and the raw value for %j",
    (raw) => {
      expect(parseYear(raw, currentYear)).toEqual({ year: null, invalidRaw: raw });
    },
  );

  it.each([["999"], ["1"], ["99999"], [String(currentYear + 1)]])(
    "returns a null year and the raw value for the year %j out of range",
    (raw) => {
      expect(parseYear(raw, currentYear)).toEqual({ year: null, invalidRaw: raw });
    },
  );

  it("moves the upper bound with the business clock", () => {
    clock.set(new Date("2027-01-01T12:00:00Z"));
    expect(parseYear("2027", brusselsYear(clock.now()))).toEqual({ year: 2027, invalidRaw: null });
  });
});
