import { parseYear } from "#src/modules/catalogue/import/parse-year";

describe("parseYear", () => {
  it.each([
    ["1994", 1994],
    [" 1994 ", 1994],
  ])("reads %j as the year %i", (raw, year) => {
    expect(parseYear(raw)).toEqual({ year, invalidRaw: null });
  });

  it.each([[""], ["   "], ["0"]])("treats %j as an unknown year without an anomaly", (raw) => {
    expect(parseYear(raw)).toEqual({ year: null, invalidRaw: null });
  });

  it.each([["19x4"], ["1999-2001"], ["12345678901234567890"], ["-5"], ["19.5"]])(
    "returns a null year and the raw value for %j",
    (raw) => {
      expect(parseYear(raw)).toEqual({ year: null, invalidRaw: raw });
    },
  );
});
