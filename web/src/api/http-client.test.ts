import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-error";
import { apiRequest } from "./http-client";

function stubFetch(createResponse: () => Response) {
  const fetchMock = vi.fn(() => Promise.resolve(createResponse()));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function captureError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (rejection: unknown) => rejection,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

describe("apiRequest", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves with the parsed body of a 200 JSON answer", async () => {
    const fetchMock = stubFetch(() => Response.json({ status: "ok" }));

    await expect(apiRequest<{ status: string }>("/health")).resolves.toEqual({ status: "ok" });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/health");
    expect(init.credentials).toBe("same-origin");
  });

  it("sends a JSON content type when a body is given", async () => {
    const fetchMock = stubFetch(() => Response.json({}));

    await apiRequest("/things", { method: "POST", body: JSON.stringify({ a: 1 }) });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("sends a JSON content type on a state-changing request without a body", async () => {
    const fetchMock = stubFetch(() => new Response(null, { status: 204 }));

    await apiRequest("/things/1", { method: "DELETE" });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("does not send a content type on a GET without a body", async () => {
    const fetchMock = stubFetch(() => Response.json({}));

    await apiRequest("/things");

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).has("Content-Type")).toBe(false);
  });

  it("maps an error envelope to an ApiError", async () => {
    stubFetch(() =>
      Response.json({ error: { code: "NO_COPY_AVAILABLE", message: "m", details: {} } }, { status: 409 }),
    );

    const error = await captureError(apiRequest("/loans"));

    expect(error.status).toBe(409);
    expect(error.code).toBe("NO_COPY_AVAILABLE");
    expect(error.message).toBe("m");
    expect(error.details).toEqual({});
  });

  it("defaults details to an empty object when the envelope has none", async () => {
    stubFetch(() => Response.json({ error: { code: "NOT_FOUND", message: "m" } }, { status: 404 }));

    const error = await captureError(apiRequest("/loans"));

    expect(error.details).toEqual({});
  });

  it("maps a non-JSON error answer to UNKNOWN_ERROR with the HTTP status", async () => {
    stubFetch(
      () =>
        new Response("<html>Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
    );

    const error = await captureError(apiRequest("/health"));

    expect(error.status).toBe(502);
    expect(error.code).toBe("UNKNOWN_ERROR");
  });

  it("maps a JSON error answer without envelope to UNKNOWN_ERROR", async () => {
    stubFetch(() => Response.json({ status: "unavailable" }, { status: 503 }));

    const error = await captureError(apiRequest("/health"));

    expect(error.status).toBe(503);
    expect(error.code).toBe("UNKNOWN_ERROR");
  });

  it("maps a rejected fetch to NETWORK_ERROR with status 0", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );

    const error = await captureError(apiRequest("/health"));

    expect(error.status).toBe(0);
    expect(error.code).toBe("NETWORK_ERROR");
  });

  it("resolves undefined for a 204 answer", async () => {
    stubFetch(() => new Response(null, { status: 204 }));

    await expect(apiRequest("/loans/1")).resolves.toBeUndefined();
  });
});
