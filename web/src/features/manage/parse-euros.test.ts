import { describe, expect, it } from "vitest";
import { parseEurosToCents } from "./parse-euros";

describe("parseEurosToCents", () => {
  it.each([
    ["20", 2000],
    ["12.5", 1250],
    ["12,50", 1250],
    [" 12.50 ", 1250],
    ["0.01", 1],
    ["100000", 10_000_000],
  ])("reads %j as %i cents", (text, expected) => {
    expect(parseEurosToCents(text)).toBe(expected);
  });

  it.each(["0", "0.00", "-1", "1e3", "12.505", "abc", "", "100000.01", "12.", ".5", "1 2"])(
    "rejects %j",
    (text) => {
      expect(parseEurosToCents(text)).toBeNull();
    },
  );
});
