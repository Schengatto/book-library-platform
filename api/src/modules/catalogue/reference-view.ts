import type { Types } from "mongoose";
import { z } from "zod";
import type { ReferenceRecord } from "./reference-model";
import { viewerStatusSchema } from "./viewer-status";

export type StoredReference = ReferenceRecord & { _id: Types.ObjectId };

const referenceViewShape = {
  id: z.string(),
  isbn: z.string(),
  title: z.string(),
  author: z.string(),
  year: z.int().nullable(),
  publisher: z.string().nullable(),
  retailPriceCents: z.int(),
  copies: z.int(),
  committed: z.int(),
  freeCopies: z.int(),
};

export const referenceViewSchema = z.strictObject(referenceViewShape).meta({ id: "Reference" });

export type ReferenceView = z.infer<typeof referenceViewSchema>;

export const referenceDetailSchema = z
  .strictObject({ ...referenceViewShape, ...viewerStatusSchema.shape })
  .meta({ id: "ReferenceDetail" });

export type ReferenceDetail = z.infer<typeof referenceDetailSchema>;

export function toReferenceView(stored: StoredReference): ReferenceView {
  return {
    id: stored._id.toString(),
    isbn: stored.isbn,
    title: stored.title,
    author: stored.author,
    year: stored.year,
    publisher: stored.publisher,
    retailPriceCents: stored.retailPriceCents,
    copies: stored.copies,
    committed: stored.committed,
    freeCopies: stored.copies - stored.committed,
  };
}
