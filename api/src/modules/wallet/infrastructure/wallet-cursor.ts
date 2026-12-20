import { Types } from "mongoose";
import { z } from "zod";
import { AppError } from "#src/shared/errors/app-error";

export interface WalletPosition {
  createdAt: Date;
  id: Types.ObjectId;
}

const MAX_CURSOR_LENGTH = 600;

const cursorSchema = z
  .object({ createdAt: z.iso.datetime(), id: z.string().regex(/^[0-9a-f]{24}$/i) })
  .strict();

const invalidCursor = (): AppError => new AppError("VALIDATION_ERROR", 400, "Cursor is not valid", { field: "cursor" });

export function encodeWalletCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id })).toString("base64url");
}

export function decodeWalletCursor(raw: string): WalletPosition {
  if (raw.length === 0 || raw.length > MAX_CURSOR_LENGTH) {
    throw invalidCursor();
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  const parsed = cursorSchema.safeParse(decoded);
  if (!parsed.success) {
    throw invalidCursor();
  }
  return { createdAt: new Date(parsed.data.createdAt), id: new Types.ObjectId(parsed.data.id) };
}
