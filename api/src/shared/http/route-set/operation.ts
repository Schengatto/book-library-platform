import type { z, ZodType } from "zod";
import type { CurrentUser } from "#src/shared/http/current-user";
import type { Access, SessionAccess } from "./access";

export type HttpMethod = "get" | "post" | "patch" | "put" | "delete";
export type SuccessStatus = 200 | 201 | 202 | 204;
export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429;
export type OptionalSchema = ZodType | undefined;

export interface SuccessResponse {
  status: SuccessStatus;
  description: string;
  schema?: ZodType;
}

export interface Operation<
  P extends OptionalSchema = OptionalSchema,
  Q extends OptionalSchema = OptionalSchema,
  B extends OptionalSchema = OptionalSchema,
> {
  method: HttpMethod;
  path: string;
  summary: string;
  description?: string;
  access: Access;
  params?: P;
  query?: Q;
  body?: B;
  rawBody?: true;
  bodyMediaType?: string;
  documentedHeaders?: ZodType;
  notFoundMessage?: string;
  success: SuccessResponse;
  errorStatuses: readonly ErrorStatus[];
  businessCodes?: readonly string[];
}

export function defineOperation<const DefinedOperation extends Operation>(operation: DefinedOperation): DefinedOperation {
  return operation;
}

type DeclaredOutput<DefinedOperation, Key extends "params" | "query" | "body"> = DefinedOperation extends Record<Key, infer Schema extends ZodType>
  ? z.output<Schema>
  : undefined;

type ParsedBody<DefinedOperation> = DefinedOperation extends { rawBody: true }
  ? undefined
  : DeclaredOutput<DefinedOperation, "body">;

type CurrentUserFor<DefinedOperation extends Operation> = [DefinedOperation["access"]] extends [SessionAccess]
  ? CurrentUser
  : CurrentUser | undefined;

export interface RouteInput<DefinedOperation extends Operation> {
  params: DeclaredOutput<DefinedOperation, "params">;
  query: DeclaredOutput<DefinedOperation, "query">;
  body: ParsedBody<DefinedOperation>;
  currentUser: CurrentUserFor<DefinedOperation>;
}
