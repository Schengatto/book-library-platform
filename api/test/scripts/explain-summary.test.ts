import { boundsKeyOf, summariseExplain, type ExplainResult } from "../../scripts/load/explain-summary";

const executionStats = { nReturned: 21, totalKeysExamined: 30, totalDocsExamined: 30, executionTimeMillis: 4 };

function explainWith(winningPlan: object): ExplainResult {
  return { queryPlanner: { winningPlan }, executionStats };
}

const titleScan = {
  stage: "IXSCAN",
  indexName: "titlePrefixes_1_sortKey_1",
  keyPattern: { titlePrefixes: 1, sortKey: 1 },
  indexBounds: { titlePrefixes: ['["harr", "harr"]'], sortKey: ["[MinKey, MaxKey]"] },
};

describe("summariseExplain", () => {
  it("finds the index scan under the fetch and projection stages", () => {
    const summary = summariseExplain(
      explainWith({ stage: "PROJECTION_SIMPLE", inputStage: { stage: "FETCH", inputStage: titleScan } }),
    );

    expect(summary).toMatchObject({
      indexName: "titlePrefixes_1_sortKey_1",
      firstKeyPath: "titlePrefixes",
      nReturned: 21,
      totalKeysExamined: 30,
      totalDocsExamined: 30,
    });
  });

  it("finds the index scan inside a query plan of the slot-based engine", () => {
    const summary = summariseExplain(explainWith({ queryPlan: { stage: "FETCH", inputStage: titleScan } }));

    expect(summary.indexName).toBe("titlePrefixes_1_sortKey_1");
  });

  it("throws when the plan has no index scan", () => {
    expect(() => summariseExplain(explainWith({ stage: "COLLSCAN" }))).toThrow("no index scan");
  });
});

describe("boundsKeyOf", () => {
  it("names the word of an equality bound on a prefix key", () => {
    const summary = summariseExplain(explainWith(titleScan));

    expect(boundsKeyOf(summary)).toBe("titlePrefixes:harr");
  });

  it("keeps every bound when the first key is bounded more than once", () => {
    const twoBounds = { ...titleScan, indexBounds: { titlePrefixes: ['["harr", "harr"]', '["pot", "pot"]'] } };

    expect(boundsKeyOf(summariseExplain(explainWith(twoBounds)))).toBe("titlePrefixes:harr|pot");
  });

  it("reduces a range on year to the key name", () => {
    const yearScan = { stage: "IXSCAN", keyPattern: { year: 1, sortKey: 1 }, indexBounds: { year: ["[1990, 1992]"] } };

    expect(boundsKeyOf(summariseExplain(explainWith(yearScan)))).toBe("year");
  });
});
