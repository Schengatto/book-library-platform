import type { Model } from "mongoose";
import type { ReferenceRecord } from "#src/modules/catalogue/reference-model";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import type { Vocabulary } from "./vocabulary";

const FIRST_YEAR = 1900;
const YEAR_SPAN = 126;
const UNKNOWN_YEAR_SHARE = 0.05;
const ISBN_PREFIX = "978";
const ISBN_BODY_LENGTH = 9;
const LOAD_WRITE_CONCERN = { w: 1, journal: false };
const PUBLISHERS = ["Northgate Press", "Harbour Books", "Linden House", "Alder & Finch", "Quill Row"];

export interface InsertOptions {
  total: number;
  batchSize: number;
  concurrentBatches: number;
  vocabulary: Vocabulary;
  yearRandom: () => number;
  loadedAt: Date;
  onBatchInserted?: (insertedSoFar: number) => void;
}

function isbn13CheckDigit(body: string): number {
  const weightedSum = body.split("").reduce((sum, digit, position) => sum + Number(digit) * (position % 2 === 0 ? 1 : 3), 0);
  return (10 - (weightedSum % 10)) % 10;
}

export function syntheticIsbn(index: number): string {
  const body = ISBN_PREFIX + String(index).padStart(ISBN_BODY_LENGTH, "0");
  return body + String(isbn13CheckDigit(body));
}

function syntheticReference(index: number, options: InsertOptions): ReferenceRecord {
  const isbn = syntheticIsbn(index);
  const title = options.vocabulary.drawTitle();
  const author = options.vocabulary.drawAuthor();
  const year = options.yearRandom() < UNKNOWN_YEAR_SHARE ? null : FIRST_YEAR + Math.floor(options.yearRandom() * YEAR_SPAN);
  return {
    isbn,
    title,
    author,
    publisher: PUBLISHERS[index % PUBLISHERS.length] ?? null,
    year,
    retailPriceCents: 2000,
    copies: 4,
    committed: 0,
    waitingCount: 0,
    ...deriveSearchFields({ isbn, title, author }),
    createdAt: options.loadedAt,
    updatedAt: options.loadedAt,
  };
}

function batchRanges(options: InsertOptions): { start: number; end: number }[] {
  const batchCount = Math.ceil(options.total / options.batchSize);
  return Array.from({ length: batchCount }, (_, batch) => ({
    start: batch * options.batchSize,
    end: Math.min((batch + 1) * options.batchSize, options.total),
  }));
}

export async function insertSyntheticReferences(model: Model<ReferenceRecord>, options: InsertOptions): Promise<number> {
  const ranges = batchRanges(options);
  for (let groupStart = 0; groupStart < ranges.length; groupStart += options.concurrentBatches) {
    const group = ranges.slice(groupStart, groupStart + options.concurrentBatches);
    const documents = group.map(({ start, end }) =>
      Array.from({ length: end - start }, (_, offset) => syntheticReference(start + offset, options)),
    );
    await Promise.all(documents.map((batch) => model.collection.insertMany(batch, { ordered: false, writeConcern: LOAD_WRITE_CONCERN })));
    options.onBatchInserted?.(group[group.length - 1]?.end ?? 0);
  }
  return options.total;
}
