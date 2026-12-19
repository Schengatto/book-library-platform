import { Types } from "mongoose";
import { z } from "zod";
import type { HistoryPosition } from "#src/modules/circulation/infrastructure/member-borrowing-repository";
import { AppError } from "#src/shared/errors/app-error";

const cursorSchema = z
  .object({ heldAt: z.iso.datetime(), id: z.string().regex(/^[0-9a-f]{24}$/i) })
  .strict();

const invalidCursor = (): AppError => new AppError("VALIDATION_ERROR", 400, "Cursor is not valid", { field: "cursor" });

export function encodeHistoryCursor({ heldAt, id }: HistoryPosition): string {
  return Buffer.from(JSON.stringify({ heldAt: heldAt.toISOString(), id: id.toHexString() })).toString("base64url");
}

export function decodeHistoryCursor(raw: string): HistoryPosition {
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
  return { heldAt: new Date(parsed.data.heldAt), id: new Types.ObjectId(parsed.data.id) };
}
