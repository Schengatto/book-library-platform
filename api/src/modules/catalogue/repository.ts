import type { Connection } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "./reference-model";
import type { StoredReference } from "./reference-view";

export interface CatalogueRepository {
  findById(id: string): Promise<StoredReference | null>;
}

export function createCatalogueRepository(connection: Connection): CatalogueRepository {
  return {
    findById: (id) => connection.model<ReferenceRecord>(REFERENCE_MODEL).findById(id).lean<StoredReference>().exec(),
  };
}
