import { mongo, type Connection, type Types } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { AppError } from "#src/shared/errors/app-error";
import { buildSearchQuery } from "./build-search-query";
import { encodeCursor } from "./cursor";
import {
  MAX_QUERY_TIME_MS,
  PAGE_SIZE,
  type CatalogueSearch,
  type SearchCursor,
  type SearchItem,
  type SearchPage,
  type SearchQueryPlan,
} from "./search-types";

const MONGO_MAX_TIME_EXPIRED_CODE = 50;
const LATEST_PUBLICATIONS_INDEX = { year: -1, sortKey: 1 } as const;
const SEARCH_RESULT_PROJECTION = "isbn title author year copies committed sortKey";

type FoundReference = Pick<ReferenceRecord, "isbn" | "title" | "author" | "year" | "copies" | "committed" | "sortKey"> & {
  _id: Types.ObjectId;
};

function toSearchItem(found: FoundReference): SearchItem {
  return {
    id: found._id.toString(),
    isbn: found.isbn,
    title: found.title,
    author: found.author,
    year: found.year,
    copies: found.copies,
    freeCopies: found.copies - found.committed,
  };
}

function cursorAfter(last: FoundReference, plan: SearchQueryPlan): SearchCursor {
  const yearOrdered = "year" in plan.sort;
  return yearOrdered && last.year !== null ? { y: last.year, k: last.sortKey } : { k: last.sortKey };
}

function toSearchPage(found: FoundReference[], plan: SearchQueryPlan): SearchPage {
  const pageDocuments = found.slice(0, PAGE_SIZE);
  const last = pageDocuments.at(-1);
  const hasNextPage = found.length > PAGE_SIZE && last !== undefined;
  return {
    items: pageDocuments.map(toSearchItem),
    nextCursor: hasNextPage ? encodeCursor(cursorAfter(last, plan)) : null,
  };
}

function isMaxTimeExpired(error: unknown): boolean {
  return error instanceof mongo.MongoServerError && error.code === MONGO_MAX_TIME_EXPIRED_CODE;
}

export function createPrefixCatalogueSearch(connection: Connection): CatalogueSearch {
  return {
    async search(filters, cursor) {
      const plan = buildSearchQuery(filters, cursor);
      try {
        const found = await connection
          .model<ReferenceRecord>(REFERENCE_MODEL)
          .find(plan.filter)
          .hint(plan.hint)
          .sort(plan.sort)
          .limit(plan.limit)
          .maxTimeMS(MAX_QUERY_TIME_MS)
          .select(SEARCH_RESULT_PROJECTION)
          .lean<FoundReference[]>();
        return toSearchPage(found, plan);
      } catch (error) {
        if (isMaxTimeExpired(error)) {
          throw new AppError("REFINE_SEARCH", 422, "Search took too long, refine it");
        }
        throw error;
      }
    },
    async latestPublications() {
      const found = await connection
        .model<ReferenceRecord>(REFERENCE_MODEL)
        .find({ year: { $ne: null } })
        .hint(LATEST_PUBLICATIONS_INDEX)
        .sort(LATEST_PUBLICATIONS_INDEX)
        .limit(PAGE_SIZE)
        .maxTimeMS(MAX_QUERY_TIME_MS)
        .select(SEARCH_RESULT_PROJECTION)
        .lean<FoundReference[]>();
      return found.map(toSearchItem);
    },
  };
}
