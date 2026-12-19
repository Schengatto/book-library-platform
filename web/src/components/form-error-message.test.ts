import { describe, expect, it } from "vitest";
import { ApiError } from "#src/api/api-error";
import { formErrorMessage } from "./form-error-message";

describe("formErrorMessage", () => {
  it("asks to retry later on RATE_LIMITED", () => {
    expect(formErrorMessage(new ApiError(429, "RATE_LIMITED", "Too Many Requests"))).toBe(
      "Too many attempts, retry later",
    );
  });

  it("shows the message of any other API error", () => {
    expect(formErrorMessage(new ApiError(403, "WRONG_PASSWORD", "Wrong password"))).toBe("Wrong password");
  });

  it("falls back to a generic message for an unknown failure", () => {
    expect(formErrorMessage(new Error("boom"))).toBe("Something went wrong");
  });
});
