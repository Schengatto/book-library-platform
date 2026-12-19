import type { Model } from "mongoose";
import type { ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { buildSearchQuery } from "#src/modules/catalogue/search/build-search-query";
import { MAX_QUERY_TIME_MS, PAGE_SIZE, type SearchCursor } from "#src/modules/catalogue/search/search-types";
import { boundsKeyOf, summariseExplain, type ExplainResult, type ExplainSummary } from "./explain-summary";
import type { TypicalQuery } from "./typical-queries";
import { judgeQuery, type Verdict } from "./verdict";

const RESULT_FIELDS = "isbn title author year copies committed sortKey";
const MAX_TIME_EXPIRED_CODE = 50;

export interface QueryReport {
  query: TypicalQuery;
  summary: ExplainSummary;
  boundsKey: string;
  verdict: Verdict;
  hitMaxTime: boolean;
}

function hitMaxTime(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === MAX_TIME_EXPIRED_CODE;
}

async function cursorOfSecondPage(model: Model<ReferenceRecord>, query: TypicalQuery): Promise<SearchCursor> {
  const firstPage = buildSearchQuery(query.filters, null);
  const found = await model
    .find(firstPage.filter)
    .hint(firstPage.hint)
    .sort(firstPage.sort)
    .limit(firstPage.limit)
    .select("sortKey")
    .lean<{ sortKey: string }[]>();
  const lastOfFirstPage = found[PAGE_SIZE - 1];
  if (lastOfFirstPage === undefined) {
    throw new Error(`The query "${query.name}" has no second page`);
  }
  return { k: lastOfFirstPage.sortKey };
}

async function explainPlan(model: Model<ReferenceRecord>, query: TypicalQuery, withTimeLimit: boolean): Promise<ExplainResult> {
  const cursor = query.secondPage ? await cursorOfSecondPage(model, query) : null;
  const plan = buildSearchQuery(query.filters, cursor);
  const builder = model.find(plan.filter).hint(plan.hint).sort(plan.sort).limit(plan.limit).select(RESULT_FIELDS);
  const limited = withTimeLimit ? builder.maxTimeMS(MAX_QUERY_TIME_MS) : builder;
  return (await limited.explain("executionStats")) as unknown as ExplainResult;
}

async function explainWithinTimeLimit(
  model: Model<ReferenceRecord>,
  query: TypicalQuery,
): Promise<{ explain: ExplainResult; hitMaxTime: boolean }> {
  try {
    return { explain: await explainPlan(model, query, true), hitMaxTime: false };
  } catch (error) {
    if (!hitMaxTime(error)) {
      throw error;
    }
    return { explain: await explainPlan(model, query, false), hitMaxTime: true };
  }
}

export async function measureQuery(model: Model<ReferenceRecord>, query: TypicalQuery): Promise<QueryReport> {
  const { explain, hitMaxTime: expired } = await explainWithinTimeLimit(model, query);
  const summary = summariseExplain(explain);
  const boundsKey = boundsKeyOf(summary);
  const verdict = judgeQuery({ driverKey: query.driverKey, boundsKey, ...summary }, query.expectation);
  return { query, summary, boundsKey, verdict, hitMaxTime: expired };
}
