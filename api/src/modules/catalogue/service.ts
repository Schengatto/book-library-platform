import { AppError } from "#src/shared/errors/app-error";
import type { SearchQuery } from "./schemas";
import type { CatalogueRepository } from "./repository";
import { toReferenceView, type ReferenceView } from "./reference-view";
import { decodeCursor } from "./search/cursor";
import type { CatalogueSearch, SearchPage } from "./search/search-types";

const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

export interface CatalogueService {
  searchReferences(query: SearchQuery): Promise<SearchPage>;
  getReference(id: string): Promise<ReferenceView>;
}

export function createCatalogueService(repository: CatalogueRepository, catalogueSearch: CatalogueSearch): CatalogueService {
  return {
    searchReferences({ cursor, ...filters }) {
      return catalogueSearch.search(filters, cursor === undefined ? null : decodeCursor(cursor));
    },
    async getReference(id) {
      const stored = OBJECT_ID_PATTERN.test(id) ? await repository.findById(id) : null;
      if (!stored) {
        throw new AppError("NOT_FOUND", 404, "Reference not found");
      }
      return toReferenceView(stored);
    },
  };
}
