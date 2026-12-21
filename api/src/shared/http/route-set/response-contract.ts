import type { RequestHandler, Response } from "express";
import { z, type ZodType } from "zod";
import { healthOperation } from "#src/shared/http/health-operations";
import { errorEnvelopeSchema, errorStatusesOf } from "#src/shared/http/openapi/error-envelope";
import type { Operation } from "./operation";

const middlewareErrorStatuses: ReadonlySet<number> = new Set([413, 415, 429, 500]);

const unavailableHealthSchema = z.strictObject({ status: z.literal("unavailable") });

const anyBodySchema = z.unknown();

function declaredSchemaOf(operation: Operation, status: number): ZodType | undefined {
  if (status === operation.success.status) return operation.success.schema ?? anyBodySchema;
  if (operation === healthOperation && status === 503) return unavailableHealthSchema;
  const errorStatuses: readonly number[] = errorStatusesOf(operation.access, operation.errorStatuses);
  if (middlewareErrorStatuses.has(status) || errorStatuses.includes(status)) return errorEnvelopeSchema;
  return undefined;
}

function expectedSchemaOf(operation: Operation | undefined, status: number): ZodType | undefined {
  return operation === undefined ? errorEnvelopeSchema : declaredSchemaOf(operation, status);
}

function toJsonForm(body: unknown): unknown {
  return body === undefined ? undefined : JSON.parse(JSON.stringify(body));
}

function describeIssues(issues: readonly z.core.$ZodIssue[]): string {
  return issues.map((issue) => `${issue.path.map(String).join(".") || "(body)"}: ${issue.message}`).join("; ");
}

function contractViolationOf(operation: Operation | undefined, status: number, body: unknown): string | undefined {
  if (status === 204) return undefined;
  const schema = expectedSchemaOf(operation, status);
  if (schema === undefined) return `status ${String(status)} is not declared`;
  const parsed = schema.safeParse(toJsonForm(body));
  return parsed.success ? undefined : `status ${String(status)} body does not match: ${describeIssues(parsed.error.issues)}`;
}

function routeOf(operation: Operation | undefined): string {
  return operation === undefined ? "unrouted response" : `${operation.method.toUpperCase()} ${operation.path}`;
}

function guardJson(response: Response): void {
  const sendJson = response.json.bind(response);
  response.json = (body?: unknown) => {
    const { operation } = response.locals;
    const violation = contractViolationOf(operation, response.statusCode, body);
    if (violation === undefined) return sendJson(body);
    response.status(500);
    return sendJson({
      error: { code: "INTERNAL_ERROR", message: `Response contract of ${routeOf(operation)}: ${violation}`, details: {} },
    });
  };
}

export function responseContractCheck(): RequestHandler {
  return (_request, response, next) => {
    guardJson(response);
    next();
  };
}
