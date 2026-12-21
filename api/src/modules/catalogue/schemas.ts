import { z } from "zod";
import { normaliseIsbn } from "./isbn";

export const MIN_YEAR = 1000;
const MAX_COPIES = 1000;
const MAX_RETAIL_PRICE_CENTS = 10_000_000;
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

function editableFields() {
  return {
    title: z.string().trim().min(1).max(300),
    author: z.string().trim().min(1).max(200),
    publisher: z
      .string()
      .trim()
      .max(200)
      .transform((publisher) => (publisher === "" ? null : publisher))
      .nullable(),
    year: z.number().int().min(MIN_YEAR).nullable(),
    retailPriceCents: z.number().int().min(1).max(MAX_RETAIL_PRICE_CENTS),
    copies: z.number().int().min(0).max(MAX_COPIES),
  };
}

const createFields = editableFields();

export const createReferenceSchema = z
  .object({
    isbn: isbnField,
    title: createFields.title,
    author: createFields.author,
    publisher: createFields.publisher.optional(),
    year: createFields.year.optional(),
    retailPriceCents: createFields.retailPriceCents.default(DEFAULT_RETAIL_PRICE_CENTS),
    copies: createFields.copies.default(DEFAULT_COPIES),
  })
  .strict();

const editFields = editableFields();

export const editReferenceSchema = z
  .object({
    title: editFields.title.optional(),
    author: editFields.author.optional(),
    publisher: editFields.publisher.optional(),
    year: editFields.year.optional(),
    retailPriceCents: editFields.retailPriceCents.optional(),
    copies: editFields.copies.optional(),
  })
  .strict()
  .refine((changes) => Object.keys(changes).length > 0, { error: "At least one field is required" });

export function yearUpToSchema(currentYear: number) {
  return z.object({ year: z.number().max(currentYear).nullish() });
}

export type CreateReferenceInput = z.infer<typeof createReferenceSchema>;
export type EditReferenceInput = z.infer<typeof editReferenceSchema>;
