import type { Request } from "express";
import { AppError } from "#src/shared/errors/app-error";
import type { Operation } from "./operation";

export interface ParsedInput {
  params: unknown;
  query: unknown;
  body: unknown;
}

export type InputParser = (request: Request) => ParsedInput;

type ParamsParser = (requestParams: unknown) => unknown;

function createParamsParser({ method, path, params, notFoundMessage }: Operation): ParamsParser {
  if (!params) {
    return () => undefined;
  }
  if (notFoundMessage === undefined) {
    throw new Error(`${method.toUpperCase()} ${path} declares params without notFoundMessage`);
  }
  return (requestParams) => {
    const parsed = params.safeParse(requestParams);
    if (!parsed.success) {
      throw new AppError("NOT_FOUND", 404, notFoundMessage);
    }
    return parsed.data;
  };
}

function parseBodyOf({ body, rawBody }: Operation, request: Request): unknown {
  if (rawBody || !body) {
    return undefined;
  }
  const requestBody: unknown = request.body;
  return body.parse(requestBody);
}

export function createInputParser(operation: Operation): InputParser {
  const parseParams = createParamsParser(operation);
  return (request) => {
    const body = parseBodyOf(operation, request);
    const query = operation.query?.parse(request.query);
    const params = parseParams(request.params);
    return { params, query, body };
  };
}
