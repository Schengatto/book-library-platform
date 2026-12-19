import { indexWords } from "#src/modules/catalogue/normalise";
import { AppError } from "#src/shared/errors/app-error";
import { QUERY_LIMIT, type SearchCursor, type SearchFilters, type SearchQueryPlan } from "./search-types";

type SearchField = "title" | "author";

interface SearchWord {
  field: SearchField;
  word: string;
}

// Longest prefix the index stores (normalise.ts); a longer word adds a regex on the normalised text.
const MAX_PREFIX_LENGTH = 10;
const PREFIX_PATH: Record<SearchField, string> = { title: "titlePrefixes", author: "authorPrefixes" };
const NORM_PATH: Record<SearchField, string> = { title: "titleNorm", author: "authorNorm" };

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collectWords(field: SearchField, text: string | undefined): SearchWord[] {
  return [...new Set(indexWords(text ?? ""))].map((word) => ({ field, word }));
}

function longestWord(words: SearchWord[]): SearchWord {
  return words.reduce((best, candidate) => (candidate.word.length > best.word.length ? candidate : best));
}

function conditionsOf({ field, word }: SearchWord): Record<string, unknown>[] {
  const prefixCondition = { [PREFIX_PATH[field]]: word.slice(0, MAX_PREFIX_LENGTH) };
  if (word.length <= MAX_PREFIX_LENGTH) {
    return [prefixCondition];
  }
  return [prefixCondition, { [NORM_PATH[field]]: { $regex: `(^| )${escapeRegex(word)}` } }];
}

function yearCondition({ yearFrom, yearTo }: SearchFilters): Record<string, unknown> {
  if (yearFrom === undefined && yearTo === undefined) {
    return {};
  }
  return {
    year: {
      ...(yearFrom === undefined ? {} : { $gte: yearFrom }),
      ...(yearTo === undefined ? {} : { $lte: yearTo }),
    },
  };
}

function cursorOfWrongOrder(): AppError {
  return new AppError("VALIDATION_ERROR", 400, "Cursor does not match the search", { field: "cursor" });
}

function keysetCondition(cursor: SearchCursor | null, yearOrdered: boolean): Record<string, unknown> {
  if (!cursor) {
    return {};
  }
  if (yearOrdered && "y" in cursor) {
    return { $or: [{ year: { $gt: cursor.y } }, { year: cursor.y, sortKey: { $gt: cursor.k } }] };
  }
  if (!yearOrdered && !("y" in cursor)) {
    return { sortKey: { $gt: cursor.k } };
  }
  throw cursorOfWrongOrder();
}

export function buildSearchQuery(filters: SearchFilters, cursor: SearchCursor | null): SearchQueryPlan {
  const titleWords = collectWords("title", filters.title);
  const authorWords = collectWords("author", filters.author);
  const year = yearCondition(filters);
  const yearOrdered = titleWords.length === 0 && authorWords.length === 0;
  if (yearOrdered && Object.keys(year).length === 0) {
    throw new AppError("REFINE_SEARCH", 422, "Refine the search with a longer word or a year");
  }
  const keyset = keysetCondition(cursor, yearOrdered);
  if (yearOrdered) {
    return {
      filter: { ...year, ...keyset },
      hint: { year: 1, sortKey: 1 },
      sort: { year: 1, sortKey: 1 },
      limit: QUERY_LIMIT,
    };
  }
  const driver = longestWord(titleWords.length > 0 ? titleWords : authorWords);
  const otherWords = [...titleWords, ...authorWords].filter((candidate) => candidate !== driver);
  return {
    filter: { $and: [driver, ...otherWords].flatMap(conditionsOf), ...year, ...keyset },
    hint: { [PREFIX_PATH[driver.field]]: 1, sortKey: 1 },
    sort: { sortKey: 1 },
    limit: QUERY_LIMIT,
  };
}
