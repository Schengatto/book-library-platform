import type { ZodType } from "zod";
import type { Access } from "#src/shared/http/route-set/access";
import type { Operation, SuccessResponse } from "#src/shared/http/route-set/operation";
import { convertRequestSchema, convertResponseSchema, type ComponentSchemas } from "./convert-schema";
import { errorResponseOf, errorStatusesOf } from "./error-envelope";
import { parametersOf } from "./parameters";

export const sessionSecuritySchemeName = "sessionCookie";

const publicAccesses = new Set<Access>(["public", "provider"]);

function descriptionOf(operation: Operation): string | undefined {
  const codes = operation.businessCodes ?? [];
  const codesLine = codes.length > 0 ? `Business error codes: ${codes.join(", ")}.` : undefined;
  const paragraphs = [operation.description, codesLine].filter((paragraph) => paragraph !== undefined);
  return paragraphs.length > 0 ? paragraphs.join("\n\n") : undefined;
}

function requestBodyOf(body: ZodType, mediaType = "application/json"): Record<string, unknown> {
  return {
    required: !body.safeParse(undefined).success,
    content: { [mediaType]: { schema: convertRequestSchema(body) } },
  };
}

function successResponseOf(success: SuccessResponse, components: ComponentSchemas): Record<string, unknown> {
  if (!success.schema || success.status === 204) return { description: success.description };
  return {
    description: success.description,
    content: { "application/json": { schema: convertResponseSchema(success.schema, components) } },
  };
}

function responsesOf(operation: Operation, components: ComponentSchemas): Record<string, unknown> {
  const successEntry: [string, unknown] = [String(operation.success.status), successResponseOf(operation.success, components)];
  const errorEntries = errorStatusesOf(operation.access, operation.errorStatuses).map(
    (status): [string, unknown] => [String(status), errorResponseOf(status)],
  );
  return Object.fromEntries([successEntry, ...errorEntries]);
}

export function operationObjectOf(operation: Operation, components: ComponentSchemas): Record<string, unknown> {
  const parameters = parametersOf(operation);
  const { body } = operation;
  const description = descriptionOf(operation);
  return {
    summary: operation.summary,
    ...(description === undefined ? {} : { description }),
    ...(publicAccesses.has(operation.access) ? {} : { security: [{ [sessionSecuritySchemeName]: [] }] }),
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(body ? { requestBody: requestBodyOf(body, operation.bodyMediaType) } : {}),
    responses: responsesOf(operation, components),
  };
}
