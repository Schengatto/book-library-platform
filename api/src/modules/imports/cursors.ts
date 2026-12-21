import { Types } from "mongoose";
import { z } from "zod";
import { OBJECT_ID_PATTERN } from "#src/shared/db/object-id";
import { AppError } from "#src/shared/errors/app-error";

export interface RunPosition {
  startedAt: Date;
  id: Types.ObjectId;
}

const objectIdText = z.string().regex(OBJECT_ID_PATTERN);
const runCursorSchema = z.object({ startedAt: z.iso.datetime(), id: objectIdText }).strict();
const anomalyCursorSchema = z.object({ id: objectIdText }).strict();

const invalidCursor = (): AppError => new AppError("VALIDATION_ERROR", 400, "Cursor is not valid", { field: "cursor" });

function encode(payload: object): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decode<Schema extends z.ZodType>(raw: string, schema: Schema): z.infer<Schema> {
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  const parsed = schema.safeParse(decoded);
  if (!parsed.success) {
    throw invalidCursor();
  }
  return parsed.data;
}

export function encodeRunCursor({ startedAt, id }: RunPosition): string {
  return encode({ startedAt: startedAt.toISOString(), id: id.toHexString() });
}

export function decodeRunCursor(raw: string): RunPosition {
  const { startedAt, id } = decode(raw, runCursorSchema);
  return { startedAt: new Date(startedAt), id: new Types.ObjectId(id) };
}

export function encodeAnomalyCursor(id: Types.ObjectId): string {
  return encode({ id: id.toHexString() });
}

export function decodeAnomalyCursor(raw: string): Types.ObjectId {
  return new Types.ObjectId(decode(raw, anomalyCursorSchema).id);
}
