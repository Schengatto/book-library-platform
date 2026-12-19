import { decodeHTML } from "entities";
import { normaliseIsbn } from "#src/modules/catalogue/isbn";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import type { ReferenceRecord } from "#src/modules/catalogue/reference-model";
import type { RowRejectionKind } from "./anomaly-kinds";
import { parseYear } from "./parse-year";

export interface CsvRow {
  row_id?: string;
  id: string;
  title: string;
  author: string;
  publication_year: string;
  publisher: string;
}

export type NewReference = Omit<ReferenceRecord, "createdAt" | "updatedAt">;

export type MappedRow =
  | { kind: "reference"; reference: NewReference; invalidYearRaw: string | null }
  | { kind: "skipped"; reason: RowRejectionKind; rawIsbn: string };

// The CSV has no copies or price: every imported reference gets 4 copies at €20.00.
const DEFAULT_COPIES = 4;
const DEFAULT_RETAIL_PRICE_CENTS = 2000;
// HTML tags left in some CSV titles and authors, stripped before storing.
const HTML_TAG_PATTERN = /<[^>]*>/g;

function cleanText(raw: string): string {
  return decodeHTML(raw).replace(HTML_TAG_PATTERN, "").trim();
}

function skipped(reason: RowRejectionKind, row: CsvRow): MappedRow {
  return { kind: "skipped", reason, rawIsbn: row.id };
}

export function mapCsvRow(row: CsvRow): MappedRow {
  const isbn = normaliseIsbn(row.id);
  const title = cleanText(row.title);
  const author = cleanText(row.author);
  if (isbn === null) {
    return skipped("INVALID_ISBN", row);
  }
  if (title === "") {
    return skipped("EMPTY_TITLE", row);
  }
  if (author === "") {
    return skipped("EMPTY_AUTHOR", row);
  }
  const { year, invalidRaw } = parseYear(row.publication_year);
  return {
    kind: "reference",
    invalidYearRaw: invalidRaw,
    reference: {
      isbn,
      title,
      author,
      publisher: cleanText(row.publisher) || null,
      year,
      retailPriceCents: DEFAULT_RETAIL_PRICE_CENTS,
      copies: DEFAULT_COPIES,
      committed: 0,
      waitingCount: 0,
      ...deriveSearchFields({ isbn, title, author }),
    },
  };
}
