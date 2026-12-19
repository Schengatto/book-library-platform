import { ApiError } from "./api-error";

const API_PREFIX = "/api/v1";

interface ErrorEnvelope {
  error: { code: string; message: string; details?: Record<string, unknown> };
}

function isErrorEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return false;
  }
  const { error } = body;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    "message" in error &&
    typeof error.message === "string"
  );
}

function buildHeaders(init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  const method = (init.method ?? "GET").toUpperCase();
  const changesState = method !== "GET" && method !== "HEAD";
  if ((changesState || (init.body !== undefined && init.body !== null)) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

async function sendRequest(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_PREFIX}${path}`, {
      credentials: "same-origin",
      ...init,
      headers: buildHeaders(init),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "The server could not be reached");
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function toApiError(status: number, body: unknown): ApiError {
  if (!isErrorEnvelope(body)) {
    return new ApiError(status, "UNKNOWN_ERROR", `Unexpected response (${String(status)})`);
  }
  const { code, message, details } = body.error;
  return new ApiError(status, code, message, details ?? {});
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await sendRequest(path, init);
  if (response.status === 204) {
    return undefined as T;
  }
  const body = await readJson(response);
  if (!response.ok) {
    throw toApiError(response.status, body);
  }
  if (body === undefined) {
    throw new ApiError(response.status, "UNKNOWN_ERROR", "The response body could not be read");
  }
  return body as T;
}
