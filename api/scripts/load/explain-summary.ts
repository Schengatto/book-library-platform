interface PlanStage {
  stage?: string;
  indexName?: string;
  keyPattern?: Record<string, number>;
  indexBounds?: Record<string, string[]>;
  inputStage?: PlanStage;
  inputStages?: PlanStage[];
  queryPlan?: PlanStage;
}

export interface ExplainResult {
  queryPlanner: { winningPlan: PlanStage };
  executionStats: {
    nReturned: number;
    totalKeysExamined: number;
    totalDocsExamined: number;
    executionTimeMillis: number;
  };
}

export interface ExplainSummary {
  indexName: string;
  firstKeyPath: string;
  firstKeyBounds: string[];
  nReturned: number;
  totalKeysExamined: number;
  totalDocsExamined: number;
  executionTimeMillis: number;
}

const EQUALITY_BOUNDS = /^\["(.*)", "(.*)"\]$/;

function findIndexScan(stage: PlanStage | undefined): PlanStage | undefined {
  if (stage === undefined) {
    return undefined;
  }
  if (stage.stage === "IXSCAN") {
    return stage;
  }
  const children = [stage.queryPlan, stage.inputStage, ...(stage.inputStages ?? [])];
  return children.map(findIndexScan).find((found) => found !== undefined);
}

export function summariseExplain(explain: ExplainResult): ExplainSummary {
  const indexScan = findIndexScan(explain.queryPlanner.winningPlan);
  const firstKeyPath = Object.keys(indexScan?.keyPattern ?? {})[0];
  if (indexScan === undefined || firstKeyPath === undefined) {
    throw new Error("The winning plan has no index scan");
  }
  const { nReturned, totalKeysExamined, totalDocsExamined, executionTimeMillis } = explain.executionStats;
  return {
    indexName: indexScan.indexName ?? "unknown",
    firstKeyPath,
    firstKeyBounds: indexScan.indexBounds?.[firstKeyPath] ?? [],
    nReturned,
    totalKeysExamined,
    totalDocsExamined,
    executionTimeMillis,
  };
}

export function boundsKeyOf(summary: ExplainSummary): string {
  if (summary.firstKeyPath === "year") {
    return "year";
  }
  const boundedWords = summary.firstKeyBounds.map((bounds) => {
    const [, lower, upper] = EQUALITY_BOUNDS.exec(bounds) ?? [];
    return lower !== undefined && lower === upper ? lower : bounds;
  });
  return `${summary.firstKeyPath}:${boundedWords.join("|")}`;
}
