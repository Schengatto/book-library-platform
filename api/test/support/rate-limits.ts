import { DEFAULT_RATE_LIMITS, type RateLimitSettings } from "#src/shared/http/rate-limits";

export function uniformRateLimits(limit: number): RateLimitSettings {
  return {
    windowMs: DEFAULT_RATE_LIMITS.windowMs,
    perAddress: { login: limit, signup: limit, resetRequest: limit, resetConfirm: limit, accountDeletion: limit },
    perAccount: { login: limit, resetRequest: limit, accountDeletion: limit },
  };
}
