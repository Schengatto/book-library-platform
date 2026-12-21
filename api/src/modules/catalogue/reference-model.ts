import { Schema } from "mongoose";

export const REFERENCE_MODEL = "Reference";

export interface ReferenceRecord {
  isbn: string;
  title: string;
  author: string;
  publisher: string | null;
  year: number | null;
  retailPriceCents: number;
  copies: number;
  committed: number;
  waitingCount: number;
  titleNorm: string;
  authorNorm: string;
  titlePrefixes: string[];
  authorPrefixes: string[];
  sortKey: string;
  createdAt: Date;
  updatedAt: Date;
}

const referenceDefinition = {
  isbn: { type: String, required: true },
  title: { type: String, required: true },
  author: { type: String, required: true },
  publisher: { type: String, default: null },
  year: { type: Number, default: null },
  retailPriceCents: { type: Number, default: 2000 },
  copies: { type: Number, default: 4 },
  committed: { type: Number, default: 0 },
  waitingCount: { type: Number, default: 0 },
  titleNorm: { type: String, required: true },
  authorNorm: { type: String, required: true },
  titlePrefixes: { type: [String], default: [] },
  authorPrefixes: { type: [String], default: [] },
  sortKey: { type: String, required: true },
};

export const referenceSchema = new Schema<ReferenceRecord>(referenceDefinition, { autoIndex: false, timestamps: true });

referenceSchema.index({ isbn: 1 }, { unique: true });
referenceSchema.index({ titlePrefixes: 1, sortKey: 1 });
referenceSchema.index({ authorPrefixes: 1, sortKey: 1 });
referenceSchema.index({ year: 1, sortKey: 1 });
referenceSchema.index({ year: -1, sortKey: 1 });
referenceSchema.index({ waitingCount: 1 }, { partialFilterExpression: { waitingCount: { $gt: 0 } } });
