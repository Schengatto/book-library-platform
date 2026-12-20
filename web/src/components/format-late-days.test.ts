import { describe, expect, it } from "vitest";
import { formatLateDays } from "./format-late-days";

describe("formatLateDays", () => {
  it("uses the singular for one day and the plural otherwise", () => {
    expect(formatLateDays(1)).toBe("1 day late");
    expect(formatLateDays(15)).toBe("15 days late");
  });
});
