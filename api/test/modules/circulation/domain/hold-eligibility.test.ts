import { explainMemberRefusal, isSkippableRefusal } from "#src/modules/circulation/domain/hold-eligibility";

describe("explainMemberRefusal", () => {
  it("answers ELIGIBLE when the member is under the limit and the balance covers the hold fee", () => {
    expect(explainMemberRefusal({ commitments: 2, balanceCents: 300 })).toBe("ELIGIBLE");
  });

  it("answers LIMIT_REACHED before any balance reason", () => {
    expect(explainMemberRefusal({ commitments: 3, balanceCents: -100 })).toBe("LIMIT_REACHED");
  });

  it("separates a negative balance from a balance below the hold fee", () => {
    expect(explainMemberRefusal({ commitments: 0, balanceCents: -1 })).toBe("NEGATIVE");
    expect(explainMemberRefusal({ commitments: 0, balanceCents: 299 })).toBe("BELOW_HOLD_FEE");
  });
});

describe("isSkippableRefusal", () => {
  it.each(["LIMIT_REACHED", "NEGATIVE", "BELOW_HOLD_FEE"] as const)("skips a candidate refused as %s", (outcome) => {
    expect(isSkippableRefusal(outcome)).toBe(true);
  });

  it("does not skip an eligible member", () => {
    expect(isSkippableRefusal("ELIGIBLE")).toBe(false);
  });
});
