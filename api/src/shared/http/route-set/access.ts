import type { RequestHandler } from "express";
import { requireRole } from "#src/shared/http/require-role";

export type Access = "public" | "signed-in" | "member" | "librarian" | "provider";
export type SessionAccess = Extract<Access, "signed-in" | "member" | "librarian">;

const accessChecks: Record<Access, readonly RequestHandler[]> = {
  public: [],
  provider: [],
  "signed-in": [requireRole("MEMBER", "LIBRARIAN")],
  member: [requireRole("MEMBER")],
  librarian: [requireRole("LIBRARIAN")],
};

export function accessChecksOf(access: Access): readonly RequestHandler[] {
  return accessChecks[access];
}
