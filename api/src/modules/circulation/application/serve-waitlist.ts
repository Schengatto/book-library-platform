import type { ClientSession, Connection, Types } from "mongoose";
import { isSkippableServeError } from "#src/modules/circulation/domain/waitlist-entry";
import { createHoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";
import { nextBatchFilter, type BatchPosition } from "#src/modules/circulation/infrastructure/waitlist-batch-filter";
import { createWaitlistReads, type WaitingCandidate } from "#src/modules/circulation/infrastructure/waitlist-reads";
import { reconcileMemberLateFees } from "#src/modules/wallet/application/reconcile-member-late-fees";
import type { Logger } from "#src/shared/logging/logger";
import { createHold } from "./create-hold";
import { holdRefusalError } from "./hold-refusal-error";
import { HoldRefused } from "./hold-refused";

export const SERVE_BATCH_SIZE = 20;

export interface ServeWaitlistDependencies {
  connection: Connection;
  logger: Logger;
}

async function tryPromote(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  referenceId: Types.ObjectId,
  candidate: WaitingCandidate,
  now: Date,
): Promise<boolean> {
  try {
    await reconcileMemberLateFees(dependencies, session, candidate.memberId, now);
    await createHold(dependencies.connection, session, {
      memberId: candidate.memberId,
      referenceId,
      source: "WAITLIST",
      now,
    });
    return true;
  } catch (error) {
    const refusal = error instanceof HoldRefused ? holdRefusalError(error.refusal) : error;
    if (isSkippableServeError(refusal)) {
      return false;
    }
    throw error;
  }
}

async function promoteFirstEligible(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  referenceId: Types.ObjectId,
  batch: WaitingCandidate[],
  now: Date,
): Promise<boolean> {
  for (const candidate of batch) {
    if (await tryPromote(dependencies, session, referenceId, candidate, now)) {
      return true;
    }
  }
  return false;
}

export async function serveWaitlist(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  referenceId: Types.ObjectId,
  now: Date,
): Promise<boolean> {
  const reads = createWaitlistReads(dependencies.connection);
  let after: BatchPosition | null = null;

  for (;;) {
    const batch = await reads.readBatch(session, nextBatchFilter(referenceId, after), SERVE_BATCH_SIZE);
    if (await promoteFirstEligible(dependencies, session, referenceId, batch, now)) {
      return true;
    }
    const last = batch.at(-1);
    if (!last || batch.length < SERVE_BATCH_SIZE) {
      return false;
    }
    after = { joinedAt: last.joinedAt, id: last._id };
  }
}

export async function serveFreeCopies(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  referenceId: Types.ObjectId,
  now: Date,
): Promise<number> {
  const holds = createHoldRepository(dependencies.connection);
  let served = 0;
  while ((await holds.hasFreeCopy(session, referenceId)) && (await serveWaitlist(dependencies, session, referenceId, now))) {
    served += 1;
  }
  return served;
}
