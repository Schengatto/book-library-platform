import { z } from "zod";
import { normaliseIsbn } from "./isbn";

// Accepted bounds of a reference a librarian adds or edits.
const MIN_YEAR = 1000;
const MAX_COPIES = 1000;
const MAX_RETAIL_PRICE_CENTS = 10_000_000;
// Values used when a new reference omits copies or price.
const DEFAULT_COPIES = 4;
const DEFAULT_RETAIL_PRICE_CENTS = 2000;

const yearText = z
  .string()
  .regex(/^\d{1,4}$/)
  .transform(Number);

export const searchQuerySchema = z
  .object({
    title: z.string().max(300).optional(),
    author: z.string().max(200).optional(),
    yearFrom: yearText.optional(),
    yearTo: yearText.optional(),
    cursor: z.string().min(1).max(600).optional(),
  })
  .strict()
  .refine(({ yearFrom, yearTo }) => yearFrom === undefined || yearTo === undefined || yearFrom <= yearTo, {
    error: "yearFrom must not be greater than yearTo",
    path: ["yearFrom"],
  });

export type SearchQuery = z.infer<typeof searchQuerySchema>;

const isbnField = z.string().transform((raw, context) => {
  const isbn = normaliseIsbn(raw);
  if (isbn === null) {
    context.issues.push({ code: "custom", message: "Invalid ISBN", input: raw });
    return z.NEVER;
  }
  return isbn;
});

function editableFields(currentYear: number) {
  return {
    title: z.string().trim().min(1).max(300),
    author: z.string().trim().min(1).max(200),
    publisher: z
      .string()
      .trim()
      .max(200)
      .transform((publisher) => (publisher === "" ? null : publisher))
      .nullable(),
    year: z.number().int().min(MIN_YEAR).max(currentYear).nullable(),
    retailPriceCents: z.number().int().min(1).max(MAX_RETAIL_PRICE_CENTS),
    copies: z.number().int().min(0).max(MAX_COPIES),
  };
}

export function buildCreateReferenceSchema(currentYear: number) {
  const fields = editableFields(currentYear);
  return z
    .object({
      isbn: isbnField,
      title: fields.title,
      author: fields.author,
      publisher: fields.publisher.optional(),
      year: fields.year.optional(),
      retailPriceCents: fields.retailPriceCents.default(DEFAULT_RETAIL_PRICE_CENTS),
      copies: fields.copies.default(DEFAULT_COPIES),
    })
    .strict();
}

export function buildEditReferenceSchema(currentYear: number) {
  const fields = editableFields(currentYear);
  return z
    .object({
      title: fields.title.optional(),
      author: fields.author.optional(),
      publisher: fields.publisher.optional(),
      year: fields.year.optional(),
      retailPriceCents: fields.retailPriceCents.optional(),
      copies: fields.copies.optional(),
    })
    .strict()
    .refine((changes) => Object.keys(changes).length > 0, { error: "At least one field is required" });
}

export type CreateReferenceInput = z.infer<ReturnType<typeof buildCreateReferenceSchema>>;
export type EditReferenceInput = z.infer<ReturnType<typeof buildEditReferenceSchema>>;
