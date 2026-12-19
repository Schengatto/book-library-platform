import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./return-path";

describe("safeReturnPath", () => {
  it("keeps a local path with its query", () => {
    expect(safeReturnPath("/references/1?x=2")).toBe("/references/1?x=2");
  });

  it.each([null, "", "//evil.example", "/\\evil", "https://evil.example", "/\t/evil.example", "relative/path", "/login?returnTo=%2F"])(
    "falls back to the catalogue for %j",
    (raw) => {
      expect(safeReturnPath(raw)).toBe("/");
    },
  );
});
