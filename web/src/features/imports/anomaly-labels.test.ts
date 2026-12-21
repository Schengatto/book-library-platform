import { describe, expect, it } from "vitest";
import { anomalyLabel } from "./anomaly-labels";

describe("anomalyLabel", () => {
  it.each([
    ["INVALID_ISBN", "Invalid ISBN"],
    ["EMPTY_TITLE", "Missing title"],
    ["EMPTY_AUTHOR", "Missing author"],
    ["DUPLICATE_IN_FILE", "Duplicate in file"],
    ["MALFORMED_ROW", "Malformed row"],
    ["WRITE_FAILED", "Write failed"],
    ["INVALID_YEAR", "Invalid year"],
    ["IMPORT_ABORTED", "Import aborted"],
  ])("labels %s as %s", (kind, label) => {
    expect(anomalyLabel(kind)).toBe(label);
  });

  it("returns the raw kind when it has no label", () => {
    expect(anomalyLabel("NEW_KIND")).toBe("NEW_KIND");
  });
});
