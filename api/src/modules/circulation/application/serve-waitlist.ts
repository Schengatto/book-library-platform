import type { ClientSession, Connection, Types } from "mongoose";
import { explainMemberRefusal, isSkippableRefusal } from "#src/modules/circulation/domain/hold-eligibility";
import { createHoldRepository } from "#src/modules/circulation/infrastructure/hold-repository";
import { nextBatchFilter, type BatchPosition } from "#src/modules/circulation/infrastructure/waitlist-batch-filter";
import { createWaitlistReads, type WaitingCandidate } from "#src/modules/circulation/infrastructure/waitlist-reads";
import { reconcileMemberLateFees } from "#src/modules/wallet/application/reconcile-member-late-fees";
import type { Logger } from "#src/shared/logging/logger";
import { closeWaitingEntry } from "./close-waiting-entry";
import { createHold } from "./create-hold";
import { findUnservableReason } from "./find-unservable-candidate";
import { HoldRefused } from "./hold-refused";

export const SERVE_BATCH_SIZE = 20;

export interface ServeWaitlistDependencies {
  connection: Connection;
  logger: Logger;
}

function isSkippableHoldRefusal(error: unknown): boolean {
  if (!(error instanceof HoldRefused) || error.refusal.reason !== "MEMBER_NOT_ELIGIBLE" || !error.refusal.standing) {
    return false;
  }
  return isSkippableRefusal(explainMemberRefusal(error.refusal.standing));
}

async function tryPromote(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  referenceId: Types.ObjectId,
  candidate: WaitingCandidate,
  now: Date,
): Promise<boolean> {
  const unservableReason = await findUnservableReason(dependencies.connection, session, candidate.memberId, referenceId);
  if (unservableReason) {
    await closeWaitingEntry(dependencies.connection, session, { memberId: candidate.memberId, referenceId, source: "ONLINE", now });
    dependencies.logger.warn(
      { memberId: candidate.memberId.toHexString(), referenceId: referenceId.toHexString(), reason: unservableReason },
      "Waitlist entry dropped because the candidate cannot receive the hold",
    );
    return false;
  }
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
    if (isSkippableHoldRefusal(error)) {
      return false;
    }
    if (error instanceof HoldRefused) {
      throw new Error(
        `Waitlist candidate ${candidate.memberId.toHexString()} on reference ${referenceId.toHexString()} refused: ${error.refusal.reason}`,
      );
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
): Promise<WaitingCandidate | null> {
  for (const candidate of batch) {
    if (await tryPromote(dependencies, session, referenceId, candidate, now)) {
      return candidate;
    }
  }
  return null;
}

export async function serveWaitlist(
  dependencies: ServeWaitlistDependencies,
  session: ClientSession,
  referenceId: Types.ObjectId,
  now: Date,
  startAfter: BatchPosition | null = null,
): Promise<BatchPosition | null> {
  const reads = createWaitlistReads(dependencies.connection);
  let after = startAfter;

  for (;;) {
    const batch = await reads.readBatch(session, nextBatchFilter(referenceId, after), SERVE_BATCH_SIZE);
    const promoted = await promoteFirstEligible(dependencies, session, referenceId, batch, now);
    if (promoted) {
      return { joinedAt: promoted.joinedAt, id: promoted._id };
    }
    const last = batch.at(-1);
    if (!last || batch.length < SERVE_BATCH_SIZE) {
      return null;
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
  let lastServed: BatchPosition | null = null;
  while (await holds.hasFreeCopyAndWaiters(session, referenceId)) {
    lastServed = await serveWaitlist(dependencies, session, referenceId, now, lastServed);
    if (!lastServed) {
      return served;
    }
    served += 1;
  }
  return served;
}
