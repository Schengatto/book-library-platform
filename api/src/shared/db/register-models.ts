import type { Connection, Schema } from "mongoose";
import { SESSION_MODEL, sessionSchema } from "#src/modules/auth/session-model";
import { USER_MODEL, userSchema } from "#src/modules/auth/user-model";
import { IMPORT_ANOMALY_MODEL, importAnomalySchema } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL, importRunSchema } from "#src/modules/catalogue/import/import-run-model";
import { REFERENCE_MODEL, referenceSchema } from "#src/modules/catalogue/reference-model";

const MODEL_SCHEMAS: readonly (readonly [string, Schema])[] = [
  [USER_MODEL, userSchema],
  [SESSION_MODEL, sessionSchema],
  [REFERENCE_MODEL, referenceSchema],
  [IMPORT_RUN_MODEL, importRunSchema],
  [IMPORT_ANOMALY_MODEL, importAnomalySchema],
];

export function registerModels(connection: Connection): void {
  for (const [name, schema] of MODEL_SCHEMAS) {
    if (!connection.models[name]) {
      connection.model(name, schema);
    }
  }
}
