import type { ReferenceDetail } from "#src/features/catalogue/references-api";
import { parseEurosToCents } from "./parse-euros";
import type { ReferenceBody } from "./reference-mutations";

export interface ReferenceFormValues {
  isbn: string;
  title: string;
  author: string;
  year: string;
  publisher: string;
  retailPrice: string;
  copies: string;
}

export type FieldName = keyof ReferenceFormValues;
export type FieldErrors = Partial<Record<FieldName, string>>;

const WHOLE_NUMBER_PATTERN = /^\d{1,4}$/;
const CENTS_PER_EURO = 100;

export const EMPTY_FORM_VALUES: ReferenceFormValues = {
  isbn: "",
  title: "",
  author: "",
  year: "",
  publisher: "",
  retailPrice: "20.00",
  copies: "4",
};

function formatPriceInput(cents: number): string {
  return `${String(Math.trunc(cents / CENTS_PER_EURO))}.${String(cents % CENTS_PER_EURO).padStart(2, "0")}`;
}

export function valuesFromReference(reference: ReferenceDetail): ReferenceFormValues {
  return {
    isbn: reference.isbn,
    title: reference.title,
    author: reference.author,
    year: reference.year === null ? "" : String(reference.year),
    publisher: reference.publisher ?? "",
    retailPrice: formatPriceInput(reference.retailPriceCents),
    copies: String(reference.copies),
  };
}

export function readReferenceBody(values: ReferenceFormValues): { body: ReferenceBody } | { errors: FieldErrors } {
  const retailPriceCents = parseEurosToCents(values.retailPrice);
  const year = values.year.trim();
  const copies = values.copies.trim();
  const errors: FieldErrors = {};
  if (retailPriceCents === null) {
    errors.retailPrice = "Enter a price above 0 and up to 100000.00";
  }
  if (year !== "" && !WHOLE_NUMBER_PATTERN.test(year)) {
    errors.year = "Enter a year with up to four digits";
  }
  if (!WHOLE_NUMBER_PATTERN.test(copies)) {
    errors.copies = "Enter the number of copies";
  }
  if (retailPriceCents === null || Object.keys(errors).length > 0) {
    return { errors };
  }
  return {
    body: {
      title: values.title,
      author: values.author,
      publisher: values.publisher,
      year: year === "" ? null : Number(year),
      retailPriceCents,
      copies: Number(copies),
    },
  };
}
