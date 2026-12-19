import { z } from "zod";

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
