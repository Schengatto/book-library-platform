import { describe, expect, it } from "vitest";
import { readResetToken } from "./reset-token";

describe("readResetToken", () => {
  it("reads the token from the fragment", () => {
    expect(readResetToken("#token=abc")).toBe("abc");
  });

  it.each(["", "#", "#token=", "#other=abc"])("gives null when the fragment %j has no token", (hash) => {
    expect(readResetToken(hash)).toBeNull();
  });
});
