import type { Types } from "mongoose";
import type { ReferenceRecord } from "./reference-model";

export type StoredReference = ReferenceRecord & { _id: Types.ObjectId };

export interface ReferenceView {
  id: string;
  isbn: string;
  title: string;
  author: string;
  year: number | null;
  publisher: string | null;
  retailPriceCents: number;
  copies: number;
  committed: number;
  freeCopies: number;
}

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
