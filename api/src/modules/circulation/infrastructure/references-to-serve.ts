import type { Connection, Types } from "mongoose";
import { REFERENCE_MODEL, type ReferenceRecord } from "#src/modules/catalogue/reference-model";

export const REFERENCES_TO_SERVE_FILTER = {
  waitingCount: { $gt: 0 },
  $expr: { $lt: ["$committed", "$copies"] },
};

export interface ReferenceToServe {
  _id: Types.ObjectId;
}

export function streamReferencesToServe(connection: Connection): AsyncIterable<ReferenceToServe> {
  return connection
    .model<ReferenceRecord>(REFERENCE_MODEL)
    .find(REFERENCES_TO_SERVE_FILTER, { _id: 1 })
    .lean<ReferenceToServe[]>()
    .cursor();
}
