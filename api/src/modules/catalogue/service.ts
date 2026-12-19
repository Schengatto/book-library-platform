import { AppError } from "#src/shared/errors/app-error";
import type { CreateReferenceInput, EditReferenceInput, SearchQuery } from "./schemas";
import type { CatalogueRepository } from "./repository";
import { toReferenceView, type ReferenceView, type StoredReference } from "./reference-view";
import { deriveSearchFields } from "./search-fields";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import { decodeCursor } from "./search/cursor";
import type { CatalogueSearch, SearchPage } from "./search/search-types";

const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

export interface CatalogueService {
  searchReferences(query: SearchQuery): Promise<SearchPage>;
  getReference(id: string): Promise<ReferenceView>;
  addReference(input: CreateReferenceInput): Promise<ReferenceView>;
  editReference(id: string, changes: EditReferenceInput): Promise<ReferenceView>;
  deleteReference(id: string): Promise<void>;
}

function notFound(): AppError {
  return new AppError("NOT_FOUND", 404, "Reference not found");
}

export function createCatalogueService(repository: CatalogueRepository, catalogueSearch: CatalogueSearch): CatalogueService {
  const findStored = async (id: string): Promise<StoredReference | null> =>
    OBJECT_ID_PATTERN.test(id) ? repository.findById(id) : null;

  const requireStored = async (id: string): Promise<StoredReference> => {
    const stored = await findStored(id);
    if (!stored) {
      throw notFound();
    }
    return stored;
  };

  const searchFieldsOfChanges = async (id: string, changes: EditReferenceInput) => {
    if (changes.title === undefined && changes.author === undefined) {
      return {};
    }
    const current = await requireStored(id);
    return deriveSearchFields({
      isbn: current.isbn,
      title: changes.title ?? current.title,
      author: changes.author ?? current.author,
    });
  };

  const explainRejectedEdit = async (id: string): Promise<AppError> => {
    const stored = await findStored(id);
    if (!stored) {
      return notFound();
    }
    return new AppError("COPIES_BELOW_COMMITTED", 409, "Copies cannot be lower than the copies on hold or on loan", {
      field: "copies",
      committed: stored.committed,
    });
  };

  const explainRejectedDelete = async (id: string): Promise<AppError> => {
    const stored = await findStored(id);
    if (!stored) {
      return notFound();
    }
    return new AppError("REFERENCE_IN_USE", 409, "Reference has copies on hold or on loan", { committed: stored.committed });
  };

  return {
    searchReferences({ cursor, ...filters }) {
      return catalogueSearch.search(filters, cursor === undefined ? null : decodeCursor(cursor));
    },
    async getReference(id) {
      return toReferenceView(await requireStored(id));
    },
    async addReference(input) {
      const reference = {
        ...input,
        publisher: input.publisher ?? null,
        year: input.year ?? null,
        committed: 0,
        waitingCount: 0,
        ...deriveSearchFields(input),
      };
      try {
        return toReferenceView(await repository.insert(reference));
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new AppError("ISBN_TAKEN", 409, "ISBN already in the catalogue", { field: "isbn" });
        }
        throw error;
      }
    },
    async editReference(id, changes) {
      if (!OBJECT_ID_PATTERN.test(id)) {
        throw notFound();
      }
      const searchFields = await searchFieldsOfChanges(id, changes);
      if (!(await repository.updateById(id, { ...changes, ...searchFields }))) {
        throw await explainRejectedEdit(id);
      }
      return toReferenceView(await requireStored(id));
    },
    async deleteReference(id) {
      if (!OBJECT_ID_PATTERN.test(id)) {
        throw notFound();
      }
      if (!(await repository.deleteUnusedById(id))) {
        throw await explainRejectedDelete(id);
      }
    },
  };
}
