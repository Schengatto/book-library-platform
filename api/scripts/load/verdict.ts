export const SELECTIVE_DOCS_LIMIT = 105;

export type Expectation = "selective" | "adversarial";

export interface QueryMeasure {
  driverKey: string;
  boundsKey: string;
  totalDocsExamined: number;
  totalKeysExamined: number;
  nReturned: number;
  executionTimeMillis: number;
}

export interface Verdict {
  status: "pass" | "fail" | "measured";
  reasons: string[];
}

export function judgeQuery(measure: QueryMeasure, expectation: Expectation): Verdict {
  if (measure.boundsKey !== measure.driverKey) {
    return {
      status: "fail",
      reasons: [`bounds on ${measure.boundsKey}, expected the longest word ${measure.driverKey}`],
    };
  }
  if (expectation === "adversarial") {
    return { status: "measured", reasons: [] };
  }
  if (measure.totalDocsExamined > SELECTIVE_DOCS_LIMIT) {
    return {
      status: "fail",
      reasons: [`totalDocsExamined ${String(measure.totalDocsExamined)} above ${String(SELECTIVE_DOCS_LIMIT)}`],
    };
  }
  return { status: "pass", reasons: [] };
}
