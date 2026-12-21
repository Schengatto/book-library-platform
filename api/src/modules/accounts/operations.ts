import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { deleteAccountBodySchema } from "./schemas";

export const deleteAccountOperation = defineOperation({
  method: "delete",
  path: "/",
  summary: "Delete the own account",
  description: "Needs the current password, no open loan or hold and no negative balance. Clears the session cookie.",
  access: "member",
  body: deleteAccountBodySchema,
  success: { status: 204, description: "Account deleted, session cookie cleared" },
  errorStatuses: [400, 409, 415, 429],
  businessCodes: ["WRONG_PASSWORD", "HAS_COMMITMENTS", "NEGATIVE_BALANCE", "RATE_LIMITED"],
});

export const accountsManifest: ModuleManifest = {
  basePath: "/api/v1/account",
  operations: [deleteAccountOperation],
};
