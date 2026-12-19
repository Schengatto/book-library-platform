import { createHash, randomBytes } from "node:crypto";

const SESSION_TOKEN_RANDOM_BYTES = 32;

export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_RANDOM_BYTES).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
