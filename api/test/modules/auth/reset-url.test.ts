import { buildResetUrl } from "#src/modules/auth/reset-url";

describe("buildResetUrl", () => {
  it("puts the token in the fragment of the reset page", () => {
    expect(buildResetUrl("http://localhost:8080", "abc")).toBe("http://localhost:8080/reset-password#token=abc");
  });

  it("does not double the slash when the base ends with one", () => {
    expect(buildResetUrl("http://localhost:8080/", "abc")).toBe("http://localhost:8080/reset-password#token=abc");
  });
});
