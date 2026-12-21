import { z } from "zod";

export const PAGE_SIZE = 20;
export const PAGE_SIZE_WITH_LOOKAHEAD = PAGE_SIZE + 1;
export const MAX_QUERY_TIME_MS = 2000;

export interface SearchFilters {
  title?: string | undefined;
  author?: string | undefined;
  yearFrom?: number | undefined;
  yearTo?: number | undefined;
}

export type SearchCursor = { k: string } | { y: number; k: string };

export const searchItemSchema = z
  .strictObject({
    id: z.string(),
    isbn: z.string(),
    title: z.string(),
    author: z.string(),
    year: z.int().nullable(),
    copies: z.int(),
    freeCopies: z.int(),
  })
  .meta({ id: "SearchItem" });

export type SearchItem = z.infer<typeof searchItemSchema>;

export const searchPageSchema = z
  .strictObject({ items: z.array(searchItemSchema), nextCursor: z.string().nullable() })
  .meta({ id: "SearchPage" });

export type SearchPage = z.infer<typeof searchPageSchema>;

export const latestPublicationsSchema = z
  .strictObject({ items: z.array(searchItemSchema) })
  .meta({ id: "LatestPublications" });

export interface CatalogueSearch {
  search(filters: SearchFilters, cursor: SearchCursor | null): Promise<SearchPage>;
  latestPublications(): Promise<SearchItem[]>;
}

export interface SearchQueryPlan {
  filter: Record<string, unknown>;
  hint: Record<string, 1>;
  sort: Record<string, 1>;
  limit: number;
}
