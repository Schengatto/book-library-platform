import type { Request, RequestHandler } from "express";
import { rateLimit, type AugmentedRequest, type Options, type RateLimitInfo } from "express-rate-limit";
import type { RealClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";

export interface RateLimitSettings {
  windowMs: number;
  perAddress: { login: number; signup: number; resetRequest: number; resetConfirm: number; accountDeletion: number };
  perAccount: { login: number; resetRequest: number; accountDeletion: number };
}

export interface AuthRateLimits {
  perAddress: Record<keyof RateLimitSettings["perAddress"], RequestHandler>;
  perAccount: Record<keyof RateLimitSettings["perAccount"], RequestHandler>;
}

interface LimiterOptions {
  limit: number;
  keyGenerator?: Options["keyGenerator"];
  skipSuccessfulRequests?: boolean;
}

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export const DEFAULT_RATE_LIMITS: RateLimitSettings = {
  windowMs: FIFTEEN_MINUTES_MS,
  perAddress: { login: 20, signup: 10, resetRequest: 10, resetConfirm: 20, accountDeletion: 10 },
  perAccount: { login: 5, resetRequest: 3, accountDeletion: 5 },
};

function accountKeyOf(request: Request): string {
  const { email } = request.body as { email: string };
  return email;
}

function sessionUserKeyOf(request: Request): string {
  if (!request.currentUser) {
    throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }
  return request.currentUser.id;
}

function secondsUntilReset(info: RateLimitInfo | undefined, windowMs: number, realClock: RealClock): number {
  const nowMs = realClock.now().getTime();
  const resetAtMs = info?.resetTime?.getTime() ?? nowMs + windowMs;
  return Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
}

function refuseWithRateLimited(realClock: RealClock): Options["handler"] {
  return (request, response, next, optionsUsed) => {
    const info = (request as AugmentedRequest)[optionsUsed.requestPropertyName];
    response.setHeader("Retry-After", String(secondsUntilReset(info, optionsUsed.windowMs, realClock)));
    next(new AppError("RATE_LIMITED", 429, "Too many requests, try again later"));
  };
}

function limiterFactory(windowMs: number, realClock: RealClock): (options: LimiterOptions) => RequestHandler {
  const handler = refuseWithRateLimited(realClock);
  return (options) => rateLimit({ windowMs, standardHeaders: false, legacyHeaders: false, handler, ...options });
}

export function createAuthRateLimits(
  { windowMs, perAddress, perAccount }: RateLimitSettings,
  realClock: RealClock,
): AuthRateLimits {
  const createLimiter = limiterFactory(windowMs, realClock);
  return {
    perAddress: {
      login: createLimiter({ limit: perAddress.login }),
      signup: createLimiter({ limit: perAddress.signup }),
      resetRequest: createLimiter({ limit: perAddress.resetRequest }),
      resetConfirm: createLimiter({ limit: perAddress.resetConfirm }),
      accountDeletion: createLimiter({ limit: perAddress.accountDeletion }),
    },
    perAccount: {
      login: createLimiter({ limit: perAccount.login, keyGenerator: accountKeyOf, skipSuccessfulRequests: true }),
      resetRequest: createLimiter({ limit: perAccount.resetRequest, keyGenerator: accountKeyOf }),
      accountDeletion: createLimiter({ limit: perAccount.accountDeletion, keyGenerator: sessionUserKeyOf }),
    },
  };
}
