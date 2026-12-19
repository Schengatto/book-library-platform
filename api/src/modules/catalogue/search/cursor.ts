import { z } from "zod";
import { AppError } from "#src/shared/errors/app-error";
import type { SearchCursor } from "./search-types";

const cursorSchema = z.union([
  z.object({ k: z.string() }).strict(),
  z.object({ y: z.number().int(), k: z.string() }).strict(),
]);

function invalidCursor(): AppError {
  return new AppError("VALIDATION_ERROR", 400, "Cursor is not valid", { field: "cursor" });
}

export function encodeCursor(cursor: SearchCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export function decodeCursor(raw: string): SearchCursor {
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
  return parsed.data;
}
