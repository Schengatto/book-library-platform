import type { Connection, Schema } from "mongoose";
import { SESSION_MODEL, sessionSchema } from "#src/modules/auth/session-model";
import { USER_MODEL, userSchema } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL, referenceSchema } from "#src/modules/catalogue/reference-model";

const MODEL_SCHEMAS: ReadonlyArray<readonly [string, Schema]> = [
  [USER_MODEL, userSchema as unknown as Schema],
  [SESSION_MODEL, sessionSchema as unknown as Schema],
  [REFERENCE_MODEL, referenceSchema as unknown as Schema],
];

export function registerModels(connection: Connection): void {
  for (const [name, schema] of MODEL_SCHEMAS) {
    if (!connection.models[name]) {
      connection.model(name, schema);
    }
  }
}
