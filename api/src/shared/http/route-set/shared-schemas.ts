import { z } from "zod";

export const emptyBodySchema = z.object({}).strict().default({});

export const emptyQuerySchema = z.object({}).strict();

export const objectIdParamsSchema = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i) }).strict();
