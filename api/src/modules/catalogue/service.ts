import { brusselsYear } from "#src/shared/brussels-time";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import { yearUpToSchema, type CreateReferenceInput, type EditReferenceInput, type SearchQuery } from "./schemas";
import type { CatalogueRepository } from "./repository";
import type { ReferenceWaitlist } from "./reference-waitlist";
import { toReferenceView, type ReferenceView, type StoredReference } from "./reference-view";
import { deriveSearchFields } from "./search-fields";
import { isDuplicateKeyError } from "#src/shared/db/duplicate-key";
import { decodeCursor } from "./search/cursor";
import type { CatalogueSearch, SearchItem, SearchPage } from "./search/search-types";
import type { ViewerStatus, ViewerStatusLookup } from "./viewer-status";
import type { CurrentUser } from "#src/shared/http/current-user";
import { isObjectIdString } from "#src/shared/db/object-id";

export interface CatalogueServiceOptions {
  repository: CatalogueRepository;
  catalogueSearch: CatalogueSearch;
  viewerStatusLookup: ViewerStatusLookup;
  referenceWaitlist: ReferenceWaitlist;
  businessClock: BusinessClock;
}

export type ReferenceDetail = ReferenceView & ViewerStatus;

export interface CatalogueService {
  searchReferences(query: SearchQuery): Promise<SearchPage>;
  latestPublications(): Promise<{ items: SearchItem[] }>;
  getReference(id: string, viewer: CurrentUser): Promise<ReferenceDetail>;
  addReference(input: CreateReferenceInput): Promise<ReferenceView>;
  editReference(id: string, changes: EditReferenceInput): Promise<ReferenceView>;
  deleteReference(id: string): Promise<void>;
}

function notFound(): AppError {
  return new AppError("NOT_FOUND", 404, "Reference not found");
}

export function createCatalogueService({
  repository,
  catalogueSearch,
  viewerStatusLookup,
  referenceWaitlist,
  businessClock,
}: CatalogueServiceOptions): CatalogueService {
  const refuseYearAfterCurrent = (year: number | null | undefined): void => {
    yearUpToSchema(brusselsYear(businessClock.now())).parse({ year });
  };

  const findStored = async (id: string): Promise<StoredReference | null> =>
    isObjectIdString(id) ? repository.findById(id) : null;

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
    async latestPublications() {
      return { items: await catalogueSearch.latestPublications() };
    },
    async getReference(id, viewer) {
      const stored = await requireStored(id);
      return { ...toReferenceView(stored), ...(await viewerStatusLookup.findViewerStatus(viewer, id)) };
    },
    async addReference(input) {
      refuseYearAfterCurrent(input.year);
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
      refuseYearAfterCurrent(changes.year);
      if (!isObjectIdString(id)) {
        throw notFound();
      }
      const update = { ...changes, ...(await searchFieldsOfChanges(id, changes)) };
      const updated =
        changes.copies === undefined
          ? await repository.updateById(id, update)
          : await referenceWaitlist.runInTransaction(async (session) => {
              const matched = await repository.updateById(id, update, session);
              if (matched) {
                await referenceWaitlist.serveFreeCopies(session, id);
              }
              return matched;
            });
      if (!updated) {
        throw await explainRejectedEdit(id);
      }
      return toReferenceView(await requireStored(id));
    },
    async deleteReference(id) {
      if (!isObjectIdString(id)) {
        throw notFound();
      }
      const deleted = await referenceWaitlist.runInTransaction(async (session) => {
        if (!(await repository.deleteUnusedById(id, session))) {
          return false;
        }
        await referenceWaitlist.cancelWaitlist(session, id);
        return true;
      });
      if (!deleted) {
        throw await explainRejectedDelete(id);
      }
    },
  };
}
