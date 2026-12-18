import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

const requestIdPattern = /^[A-Za-z0-9-]{1,64}$/;

export function assignRequestId(request: IncomingMessage, response: ServerResponse): string {
  const incoming = request.headers["x-request-id"];
  const requestId = typeof incoming === "string" && requestIdPattern.test(incoming) ? incoming : randomUUID();
  response.setHeader("X-Request-Id", requestId);
  return requestId;
}
