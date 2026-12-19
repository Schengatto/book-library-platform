import { closureKey, holdFeeKey, holdRefundKey, lateFeeKey, topUpKey } from "#src/modules/wallet/domain/idempotency-keys";

describe("idempotency keys", () => {
  it("builds one key shape per charge", () => {
    expect(topUpKey("p1")).toBe("topup:p1");
    expect(holdFeeKey("b1")).toBe("hold-fee:b1");
    expect(holdRefundKey("b1")).toBe("hold-refund:b1");
    expect(lateFeeKey("b1", "2027-03-10")).toBe("late-fee:b1:2027-03-10");
    expect(closureKey("u1")).toBe("closure:u1");
  });
});
