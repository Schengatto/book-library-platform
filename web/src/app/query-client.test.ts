import { describe, expect, it } from "vitest";
import { ApiError } from "#src/api/api-error";
import { createQueryClient } from "./query-client";

function readRetry(): (failureCount: number, error: Error) => boolean {
  const retry = createQueryClient().getDefaultOptions().queries?.retry;
  if (typeof retry !== "function") {
    throw new Error("retry is not a function");
  }
  return retry as (failureCount: number, error: Error) => boolean;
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
