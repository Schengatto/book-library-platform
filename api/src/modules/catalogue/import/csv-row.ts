import { decodeHTML } from "entities";
import { normaliseIsbn } from "#src/modules/catalogue/isbn";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import type { ReferenceRecord } from "#src/modules/catalogue/reference-model";

export interface CsvRow {
  id: string;
  title: string;
  author: string;
  publication_year: string;
  publisher: string;
}

export type NewReference = Omit<ReferenceRecord, "createdAt" | "updatedAt">;

export type MappedRow = { kind: "reference"; reference: NewReference } | { kind: "skipped"; rawIsbn: string };

const DEFAULT_COPIES = 4;
const DEFAULT_RETAIL_PRICE_CENTS = 2000;
const HTML_TAG_PATTERN = /<[^>]*>/g;

function cleanText(raw: string): string {
  return decodeHTML(raw).replace(HTML_TAG_PATTERN, "").trim();
}

function parseYear(raw: string): number | null {
  const year = Number.parseInt(raw, 10);
  return Number.isInteger(year) && year > 0 ? year : null;
}

export function mapCsvRow(row: CsvRow): MappedRow {
  const isbn = normaliseIsbn(row.id);
  const title = cleanText(row.title);
  const author = cleanText(row.author);
  if (isbn === null || title === "" || author === "") {
    return { kind: "skipped", rawIsbn: row.id };
  }
  return {
    kind: "reference",
    reference: {
      isbn,
      title,
      author,
      publisher: cleanText(row.publisher) || null,
      year: parseYear(row.publication_year),
      retailPriceCents: DEFAULT_RETAIL_PRICE_CENTS,
      copies: DEFAULT_COPIES,
      committed: 0,
      waitingCount: 0,
      ...deriveSearchFields({ isbn, title, author }),
    },
  };
}
