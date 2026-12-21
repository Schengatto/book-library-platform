import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email()).meta({ format: "email" });

export const newPasswordSchema = z.string().min(10).max(256);

export const loginBodySchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254),
    password: z.string().min(1).max(256),
  })
  .strict();

export type LoginBody = z.infer<typeof loginBodySchema>;

// Matches a session token: 32 random bytes encoded as 43 base64url characters.
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const passwordResetRequestBodySchema = z.object({ email: emailSchema }).strict();

export type PasswordResetRequestBody = z.infer<typeof passwordResetRequestBodySchema>;

export const passwordResetConfirmBodySchema = z
  .object({
    token: z.string().regex(SESSION_TOKEN_PATTERN),
    password: newPasswordSchema,
  })
  .strict();

export const signUpBodySchema = z
  .object({
    email: emailSchema,
    password: newPasswordSchema,
  })
  .strict();
