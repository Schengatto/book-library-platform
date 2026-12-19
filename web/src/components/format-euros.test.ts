import { describe, expect, it } from "vitest";
import { formatEuros } from "./format-euros";

describe("formatEuros", () => {
  it.each([
    [2000, "€20.00"],
    [5, "€0.05"],
    [0, "€0.00"],
    [1250, "€12.50"],
    [10_000_000, "€100000.00"],
    [-150, "-€1.50"],
  ])("formats %i cents as %s", (cents, expected) => {
    expect(formatEuros(cents)).toBe(expected);
  });
});
