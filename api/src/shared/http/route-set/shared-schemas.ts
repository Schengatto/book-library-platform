import { z } from "zod";
import { OBJECT_ID_PATTERN } from "#src/shared/db/object-id";

export const emptyBodySchema = z.object({}).strict().default({});

export const emptyQuerySchema = z.object({}).strict();

export const objectIdParamsSchema = z.object({ id: z.string().regex(OBJECT_ID_PATTERN) }).strict();
