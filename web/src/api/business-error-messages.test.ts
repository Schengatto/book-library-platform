import { describe, expect, it } from "vitest";
import { ApiError } from "./api-error";
import { businessErrorMessage } from "./business-error-messages";

describe("businessErrorMessage", () => {
  it.each([
    ["LIMIT_REACHED", "You already have 3 holds and loans"],
    ["NO_COPY_AVAILABLE", "No copy available, you can join the waitlist"],
    ["ALREADY_HAS_REFERENCE", "You already have this book"],
    ["HOLD_EXPIRED", "This hold has expired"],
    ["LOAN_PURCHASED", "This book was purchased through late fees and belongs to the member"],
  ])("maps %s to its text", (code, expected) => {
    expect(businessErrorMessage(new ApiError(409, code, "server text"))).toBe(expected);
  });

  it("tells a negative balance from a balance below the hold fee", () => {
    const negative = new ApiError(409, "BALANCE_TOO_LOW", "x", { reason: "NEGATIVE" });
    const belowFee = new ApiError(409, "BALANCE_TOO_LOW", "x", { reason: "BELOW_HOLD_FEE" });

    expect(businessErrorMessage(negative)).toBe("Your balance is negative, top up first");
    expect(businessErrorMessage(belowFee)).toBe("Not enough balance, top up first");
  });

  it("keeps the server message for NOT_FOUND and other API codes", () => {
    expect(businessErrorMessage(new ApiError(404, "NOT_FOUND", "No active hold"))).toBe("No active hold");
    expect(businessErrorMessage(new ApiError(500, "INTERNAL_ERROR", "Server broke"))).toBe("Server broke");
  });

  it("falls back to a generic text for a non-API error", () => {
    expect(businessErrorMessage(new TypeError("network"))).toBe("Something went wrong");
  });
});
