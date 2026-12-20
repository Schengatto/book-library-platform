import type { Connection, Types } from "mongoose";
import type { WaitlistStatus } from "#src/modules/circulation/domain/waitlist-entry";
import type { StoredWaitlistEntry } from "#src/modules/circulation/infrastructure/waitlist-model";
import { createWaitlistReads } from "#src/modules/circulation/infrastructure/waitlist-reads";

export interface WaitlistEntryView {
  referenceId: string;
  isbn: string;
  title: string;
  author: string;
  status: WaitlistStatus;
  position: number;
  joinedAt: string;
}

export interface ClosedWaitlistEntryView {
  referenceId: string;
  isbn: string;
  title: string;
  author: string;
  status: WaitlistStatus;
  joinedAt: string;
  closedAt: string | null;
}

export interface MemberWaitlist {
  waitlist: WaitlistEntryView[];
  pastWaitlist: ClosedWaitlistEntryView[];
}

export type ReadMemberWaitlist = (memberId: Types.ObjectId) => Promise<MemberWaitlist>;

export function toWaitlistEntryView(entry: StoredWaitlistEntry, position: number): WaitlistEntryView {
  return {
    referenceId: entry.referenceId.toHexString(),
    isbn: entry.isbn,
    title: entry.title,
    author: entry.author,
    status: entry.status,
    position,
    joinedAt: entry.joinedAt.toISOString(),
  };
}

function toClosedEntryView(entry: StoredWaitlistEntry): ClosedWaitlistEntryView {
  return {
    referenceId: entry.referenceId.toHexString(),
    isbn: entry.isbn,
    title: entry.title,
    author: entry.author,
    status: entry.status,
    joinedAt: entry.joinedAt.toISOString(),
    closedAt: entry.closedAt?.toISOString() ?? null,
  };
}

export function createReadMemberWaitlist(connection: Connection): ReadMemberWaitlist {
  const reads = createWaitlistReads(connection);

  return async (memberId) => {
    const [waiting, closed] = await Promise.all([reads.listWaitingOfMember(memberId), reads.listClosedOfMember(memberId)]);
    const waitlist = await Promise.all(
      waiting.map(async (entry) => toWaitlistEntryView(entry, await reads.positionOf(null, entry))),
    );
    return { waitlist, pastWaitlist: closed.map(toClosedEntryView) };
  };
}
