import { describe, expect, it } from "vitest";
import { ApiError } from "#src/api/api-error";
import { deletionErrorMessage } from "./deletion-error-message";

describe("deletionErrorMessage", () => {
  it.each([
    [1, "You still have 1 active hold or loan: return the books and cancel the holds first"],
    [3, "You still have 3 active holds and loans: return the books and cancel the holds first"],
  ])("counts %i commitments on HAS_COMMITMENTS", (commitments, expected) => {
    const error = new ApiError(409, "HAS_COMMITMENTS", "Return the books first", { commitments });

    expect(deletionErrorMessage(error)).toBe(expected);
  });

  it("shows the amount to top up in euros on NEGATIVE_BALANCE", () => {
    const error = new ApiError(409, "NEGATIVE_BALANCE", "Settle the balance first", { amountToTopUpCents: 140 });

    expect(deletionErrorMessage(error)).toBe("Your balance is negative: top up €1.40 to bring it back to €0.00");
  });

  it("keeps the server message when the details are missing", () => {
    const error = new ApiError(409, "NEGATIVE_BALANCE", "Settle the negative balance first");

    expect(deletionErrorMessage(error)).toBe("Settle the negative balance first");
  });
});
