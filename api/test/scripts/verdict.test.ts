import { judgeQuery, type QueryMeasure } from "../../scripts/load/verdict";

function measure(overrides: Partial<QueryMeasure> = {}): QueryMeasure {
  return {
    driverKey: "titlePrefixes:harry",
    boundsKey: "titlePrefixes:harry",
    totalDocsExamined: 21,
    totalKeysExamined: 21,
    nReturned: 21,
    executionTimeMillis: 3,
    ...overrides,
  };
}

describe("judgeQuery", () => {
  it("fails a query whose bounds are not on the driver word, whatever the expectation", () => {
    const wrongBounds = measure({ boundsKey: "titlePrefixes:po" });

    expect(judgeQuery(wrongBounds, "selective").status).toBe("fail");
    expect(judgeQuery(wrongBounds, "adversarial").status).toBe("fail");
  });

  it("passes a selective query at 105 documents examined and fails it at 106", () => {
    expect(judgeQuery(measure({ totalDocsExamined: 105 }), "selective").status).toBe("pass");
    expect(judgeQuery(measure({ totalDocsExamined: 106 }), "selective").status).toBe("fail");
  });

  it("only measures an adversarial query", () => {
    expect(judgeQuery(measure({ totalDocsExamined: 400_000 }), "adversarial")).toEqual({ status: "measured", reasons: [] });
  });
});
