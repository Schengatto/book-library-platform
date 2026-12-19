import { z } from "zod";

export const deleteAccountBodySchema = z
  .object({
    password: z.string().min(1).max(256),
  })
  .strict();
