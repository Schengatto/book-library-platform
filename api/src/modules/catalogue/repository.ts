import type { ClientSession, Connection } from "mongoose";
import type { NewReference } from "./import/csv-row";
import { REFERENCE_MODEL, type ReferenceRecord } from "./reference-model";
import type { StoredReference } from "./reference-view";

export type ReferenceChanges = { [Field in keyof ReferenceRecord]?: ReferenceRecord[Field] | undefined };

export interface CatalogueRepository {
  findById(id: string): Promise<StoredReference | null>;
  insert(reference: NewReference): Promise<StoredReference>;
  updateById(id: string, changes: ReferenceChanges, session?: ClientSession): Promise<boolean>;
  deleteUnusedById(id: string, session?: ClientSession): Promise<boolean>;
}

function sessionOptions(session: ClientSession | undefined): { session?: ClientSession } {
  return session ? { session } : {};
}

export function createCatalogueRepository(connection: Connection): CatalogueRepository {
  const references = () => connection.model<ReferenceRecord>(REFERENCE_MODEL);
  return {
    findById: (id) => references().findById(id).lean<StoredReference>().exec(),
    async insert(reference) {
      const created = await references().create(reference);
      return created.toObject<StoredReference>();
    },
    async updateById(id, changes, session) {
      const filter = changes.copies === undefined ? { _id: id } : { _id: id, committed: { $lte: changes.copies } };
      const result = await references().updateOne(filter, { $set: changes }, sessionOptions(session)).exec();
      return result.matchedCount > 0;
    },
    async deleteUnusedById(id, session) {
      const result = await references().deleteOne({ _id: id, committed: 0 }, sessionOptions(session)).exec();
      return result.deletedCount > 0;
    },
  };
}
