import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const newPasswordSchema = z.string().min(10).max(256);

export const loginBodySchema = z
  .object({
    email: z.string().max(254),
    password: z.string().min(1).max(256),
  })
  .strict();

export const signUpBodySchema = z
  .object({
    email: emailSchema,
    password: newPasswordSchema,
  })
  .strict();
