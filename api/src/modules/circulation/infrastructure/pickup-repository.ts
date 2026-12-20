import type { ClientSession, Connection, Types } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { ReleaseFilter } from "#src/modules/circulation/domain/release-filter";
import { BORROWING_MODEL, type BorrowingRecord, type StoredBorrowing } from "./borrowing-model";

export interface PickupFields {
  pickedUpAt: Date;
  dueDate: string;
  purchaseDay: string;
  retailPriceCents: number;
}

export interface PickupRepository {
  findRetailPriceCents(session: ClientSession, referenceId: Types.ObjectId): Promise<number | null>;
  markPickedUp(
    session: ClientSession,
    filter: ReleaseFilter<Types.ObjectId>,
    fields: PickupFields,
  ): Promise<StoredBorrowing | null>;
}

export function createPickupRepository(connection: Connection): PickupRepository {
  return {
    async findRetailPriceCents(session, referenceId) {
      const reference = await connection
        .model<ReferenceRecord>(REFERENCE_MODEL)
        .findById(referenceId, { retailPriceCents: 1 })
        .session(session)
        .lean()
        .exec();
      return reference ? reference.retailPriceCents : null;
    },

    markPickedUp(session, filter, fields) {
      return connection
        .model<BorrowingRecord>(BORROWING_MODEL)
        .findOneAndUpdate(filter, { $set: { status: "ON_LOAN", ...fields } }, { returnDocument: "after", session })
        .lean()
        .exec();
    },
  };
}
