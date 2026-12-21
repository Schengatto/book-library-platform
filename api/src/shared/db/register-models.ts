import type { Connection, Schema } from "mongoose";
import { PASSWORD_RESET_MODEL, passwordResetSchema } from "#src/modules/auth/password-reset-model";
import { SESSION_MODEL, sessionSchema } from "#src/modules/auth/session-model";
import { USER_MODEL, userSchema } from "#src/modules/auth/user-model";
import { IMPORT_ANOMALY_MODEL, importAnomalySchema } from "#src/modules/catalogue/import/import-anomaly-model";
import { IMPORT_RUN_MODEL, importRunSchema } from "#src/modules/catalogue/import/import-run-model";
import { REFERENCE_MODEL, referenceSchema } from "#src/modules/catalogue/reference-model";
import { BORROWING_MODEL, borrowingSchema } from "#src/modules/circulation/infrastructure/borrowing-model";
import { WAITLIST_MODEL, waitlistSchema } from "#src/modules/circulation/infrastructure/waitlist-model";
import { IMPORT_LOCK_MODEL, importLockSchema } from "#src/modules/imports/import-lock-model";
import { IMPORT_UPLOAD_MODEL, importUploadSchema } from "#src/modules/imports/import-upload-model";
import { OUTBOX_MODEL, outboxSchema } from "#src/modules/notifications/outbox-model";
import { PAYMENT_MODEL, paymentSchema } from "#src/modules/wallet/infrastructure/payment-model";
import {
  WALLET_TRANSACTION_MODEL,
  walletTransactionSchema,
} from "#src/modules/wallet/infrastructure/wallet-transaction-model";
import { SETTINGS_MODEL, settingsSchema } from "#src/shared/clock/settings-model";

const MODEL_SCHEMAS: readonly (readonly [string, Schema])[] = [
  [USER_MODEL, userSchema],
  [SESSION_MODEL, sessionSchema],
  [PASSWORD_RESET_MODEL, passwordResetSchema],
  [OUTBOX_MODEL, outboxSchema],
  [REFERENCE_MODEL, referenceSchema],
  [IMPORT_RUN_MODEL, importRunSchema],
  [IMPORT_ANOMALY_MODEL, importAnomalySchema],
  [IMPORT_UPLOAD_MODEL, importUploadSchema],
  [IMPORT_LOCK_MODEL, importLockSchema],
  [BORROWING_MODEL, borrowingSchema],
  [WAITLIST_MODEL, waitlistSchema],
  [WALLET_TRANSACTION_MODEL, walletTransactionSchema],
  [PAYMENT_MODEL, paymentSchema],
  [SETTINGS_MODEL, settingsSchema],
];

export function registerModels(connection: Connection): void {
  for (const [name, schema] of MODEL_SCHEMAS) {
    if (!connection.models[name]) {
      connection.model(name, schema);
    }
  }
}
