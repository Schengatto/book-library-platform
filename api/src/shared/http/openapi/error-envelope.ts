import { z } from "zod";
import type { Access } from "#src/shared/http/route-set/access";
import type { ErrorStatus } from "#src/shared/http/route-set/operation";

export const errorEnvelopeSchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        details: z.record(z.string(), z.unknown()),
      })
      .strict(),
  })
  .strict()
  .meta({ id: "ErrorEnvelope" });

export const errorEnvelopeRef = { $ref: "#/components/schemas/ErrorEnvelope" };

const errorDescriptions: Record<ErrorStatus, string> = {
  400: "Invalid request: VALIDATION_ERROR, MALFORMED_JSON or BAD_REQUEST",
  401: "Not signed in or wrong credentials",
  403: "Signed in with a role that can not do this, or a cross-origin request",
  404: "Resource not found",
  409: "Business rule violated",
  413: "Request body too large",
  415: "Request body is not application/json",
  422: "Request understood but not processable",
  429: "Too many requests, retry after the Retry-After header",
};

const signedInAccesses = new Set<Access>(["signed-in", "member", "librarian"]);
const roleAccesses = new Set<Access>(["member", "librarian"]);

function statusesFromAccess(access: Access): ErrorStatus[] {
  const statuses: ErrorStatus[] = [];
  if (signedInAccesses.has(access)) statuses.push(401);
  if (roleAccesses.has(access)) statuses.push(403);
  return statuses;
}

export function errorStatusesOf(access: Access, declaredStatuses: readonly ErrorStatus[]): ErrorStatus[] {
  const allStatuses = new Set([...statusesFromAccess(access), ...declaredStatuses]);
  return [...allStatuses].sort((left, right) => left - right);
}

export function errorResponseOf(status: ErrorStatus): Record<string, unknown> {
  return {
    description: errorDescriptions[status],
    content: { "application/json": { schema: errorEnvelopeRef } },
  };
}
