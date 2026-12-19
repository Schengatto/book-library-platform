import { describe, expect, it, vi } from "vitest";
import { ApiError } from "#src/api/api-error";
import { ME_QUERY_KEY, endSession } from "#src/api/auth";
import { createQueryClient } from "./query-client";

function readRetry(): (failureCount: number, error: Error) => boolean {
  const retry = createQueryClient({ onUnauthenticated: vi.fn() }).getDefaultOptions().queries?.retry;
  if (typeof retry !== "function") {
    throw new Error("retry is not a function");
  }
  return retry;
}

function failWith(error: ApiError): () => Promise<never> {
  return () => Promise.reject(error);
}

describe("createQueryClient retry policy", () => {
  it("does not retry a 4xx ApiError", () => {
    const retry = readRetry();

    expect(retry(0, new ApiError(404, "NOT_FOUND", "m"))).toBe(false);
    expect(retry(0, new ApiError(409, "LIMIT_REACHED", "m"))).toBe(false);
  });

  it("retries a 5xx ApiError and a network error up to three times", () => {
    const retry = readRetry();

    expect(retry(0, new ApiError(502, "UNKNOWN_ERROR", "m"))).toBe(true);
    expect(retry(2, new ApiError(0, "NETWORK_ERROR", "m"))).toBe(true);
    expect(retry(3, new ApiError(502, "UNKNOWN_ERROR", "m"))).toBe(false);
  });
});

describe("createQueryClient unauthenticated handling", () => {
  it("calls onUnauthenticated once when a query answers 401", async () => {
    const onUnauthenticated = vi.fn();
    const client = createQueryClient({ onUnauthenticated });

    await client
      .query({ queryKey: ["loans"], queryFn: failWith(new ApiError(401, "UNAUTHENTICATED", "m")) })
      .catch(() => undefined);

    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it("calls onUnauthenticated when a mutation answers 401", async () => {
    const onUnauthenticated = vi.fn();
    const client = createQueryClient({ onUnauthenticated });

    await client
      .getMutationCache()
      .build(client, { mutationFn: failWith(new ApiError(401, "UNAUTHENTICATED", "m")) })
      .execute(undefined)
      .catch(() => undefined);

    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it("ignores other errors", async () => {
    const onUnauthenticated = vi.fn();
    const client = createQueryClient({ onUnauthenticated });

    await client
      .query({ queryKey: ["loans"], queryFn: failWith(new ApiError(409, "LIMIT_REACHED", "m")) })
      .catch(() => undefined);

    expect(onUnauthenticated).not.toHaveBeenCalled();
  });
});

describe("endSession", () => {
  it("clears every cached query except me, which becomes null", () => {
    const client = createQueryClient({ onUnauthenticated: vi.fn() });
    client.setQueryData(["references", "list"], [1]);
    client.setQueryData(ME_QUERY_KEY, { id: "member-1" });

    endSession(client);

    expect(client.getQueryData(["references", "list"])).toBeUndefined();
    expect(client.getQueryData(ME_QUERY_KEY)).toBeNull();
  });
});
