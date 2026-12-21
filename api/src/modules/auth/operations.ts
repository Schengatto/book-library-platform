import { z } from "zod";
import { currentUserSchema } from "#src/shared/http/current-user";
import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { emptyBodySchema } from "#src/shared/http/route-set/shared-schemas";
import {
  loginBodySchema,
  passwordResetConfirmBodySchema,
  passwordResetRequestBodySchema,
  signUpBodySchema,
} from "./schemas";

export const signUpOperation = defineOperation({
  method: "post",
  path: "/signup",
  summary: "Sign up as a member",
  description: "Creates a member account and opens a session through the session cookie.",
  access: "public",
  body: signUpBodySchema,
  success: { status: 201, description: "The new member, signed in", schema: currentUserSchema },
  errorStatuses: [400, 403, 409, 415, 429],
  businessCodes: ["EMAIL_TAKEN", "RATE_LIMITED"],
});

export const loginOperation = defineOperation({
  method: "post",
  path: "/login",
  summary: "Log in",
  description: "Opens a session through the session cookie.",
  access: "public",
  body: loginBodySchema,
  success: { status: 200, description: "The signed-in user", schema: currentUserSchema },
  errorStatuses: [400, 401, 403, 415, 429],
  businessCodes: ["INVALID_CREDENTIALS", "RATE_LIMITED"],
});

export const logoutOperation = defineOperation({
  method: "post",
  path: "/logout",
  summary: "Log out",
  description: "Ends the session of the cookie, if any, and clears the cookie.",
  access: "public",
  body: emptyBodySchema,
  success: { status: 204, description: "Session ended, cookie cleared" },
  errorStatuses: [400, 403, 415],
});

export const passwordResetRequestOperation = defineOperation({
  method: "post",
  path: "/password-reset/request",
  summary: "Request a password reset link",
  description: "Answers the same way whether the email is registered or not.",
  access: "public",
  body: passwordResetRequestBodySchema,
  success: { status: 202, description: "A reset link is sent if the email is registered", schema: z.strictObject({}) },
  errorStatuses: [400, 403, 415, 429],
  businessCodes: ["RATE_LIMITED"],
});

export const passwordResetConfirmOperation = defineOperation({
  method: "post",
  path: "/password-reset/confirm",
  summary: "Set a new password with a reset link",
  access: "public",
  body: passwordResetConfirmBodySchema,
  success: { status: 204, description: "Password changed" },
  errorStatuses: [400, 403, 409, 415, 429],
  businessCodes: ["RESET_LINK_INVALID", "RATE_LIMITED"],
});

export const currentUserOperation = defineOperation({
  method: "get",
  path: "/me",
  summary: "Read the signed-in user",
  access: "signed-in",
  success: { status: 200, description: "The signed-in user", schema: currentUserSchema },
  errorStatuses: [],
});

export const authManifest: ModuleManifest = {
  basePath: "/api/v1/auth",
  operations: [
    signUpOperation,
    loginOperation,
    logoutOperation,
    passwordResetRequestOperation,
    passwordResetConfirmOperation,
    currentUserOperation,
  ],
};
