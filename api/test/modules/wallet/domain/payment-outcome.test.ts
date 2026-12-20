import { judgeConfirmation } from "#src/modules/wallet/domain/payment-outcome";

describe("judgeConfirmation", () => {
  const pending = { amountCents: 2000, status: "PENDING" as const };

  it("credits a pending payment confirmed with its own amount", () => {
    expect(judgeConfirmation(pending, 2000)).toEqual({ verdict: "CREDIT", payment: pending });
  });

  it("calls an unknown payment UNKNOWN", () => {
    expect(judgeConfirmation(null, 2000)).toEqual({ verdict: "UNKNOWN" });
  });

  it("calls a payment confirmed with another amount MISMATCH, whatever its status", () => {
    expect(judgeConfirmation(pending, 1999)).toEqual({ verdict: "MISMATCH" });
    expect(judgeConfirmation({ ...pending, status: "SUCCEEDED" }, 1999)).toEqual({ verdict: "MISMATCH" });
  });

  it.each(["SUCCEEDED", "ORPHANED"] as const)("calls a %s payment REPEATED", (status) => {
    expect(judgeConfirmation({ ...pending, status }, 2000)).toEqual({ verdict: "REPEATED" });
  });
});
