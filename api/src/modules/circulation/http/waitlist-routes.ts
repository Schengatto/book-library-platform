import { Router, type Request } from "express";
import { z } from "zod";
import type { JoinWaitlist } from "#src/modules/circulation/application/join-waitlist";
import type { LeaveWaitlist } from "#src/modules/circulation/application/leave-waitlist";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";

const emptyBodySchema = z.object({}).strict().default({});
const emptyQuerySchema = z.object({}).strict();

export interface WaitlistRouteDependencies {
  joinWaitlist: JoinWaitlist;
  leaveWaitlist: LeaveWaitlist;
}

function memberIdOf(request: Request): string {
  if (!request.currentUser) {
    throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
  }
  return request.currentUser.id;
}

function parseEmptyInput(request: Request): void {
  emptyQuerySchema.parse(request.query);
  emptyBodySchema.parse(request.body);
}

export function createWaitlistRoutes({ joinWaitlist, leaveWaitlist }: WaitlistRouteDependencies): Router {
  const router = Router();

  router.post("/:id/waitlist", requireRole("MEMBER"), async (request: Request<{ id: string }>, response) => {
    parseEmptyInput(request);
    response.status(201).json(await joinWaitlist(memberIdOf(request), request.params.id));
  });

  router.delete("/:id/waitlist", requireRole("MEMBER"), async (request: Request<{ id: string }>, response) => {
    parseEmptyInput(request);
    await leaveWaitlist(memberIdOf(request), request.params.id);
    response.status(204).end();
  });

  return router;
}
