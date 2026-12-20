import { describe, expect, it } from "vitest";
import { parseEuroInput } from "./money-input";

describe("parseEuroInput", () => {
  it.each([
    ["20.00", 2000],
    ["1", 100],
    ["1.00", 100],
    ["500", 50_000],
    ["500.00", 50_000],
    ["19.99", 1999],
    ["20.5", 2050],
    ["20.0", 2000],
  ])("reads %s as %i cents", (input, expectedCents) => {
    expect(parseEuroInput(input)).toBe(expectedCents);
  });

  it.each(["0.99", "0", "500.01", "501", "1,5", "abc", "", " 20.00", "0.5", "-5.00", "1000", "20.000"])(
    "refuses %j",
    (input) => {
      expect(parseEuroInput(input)).toBeNull();
    },
  );
});
