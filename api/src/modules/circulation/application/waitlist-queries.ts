import type { Connection, Types } from "mongoose";
import { z } from "zod";
import { WAITLIST_STATUSES } from "#src/modules/circulation/domain/waitlist-entry";
import type { StoredWaitlistEntry } from "#src/modules/circulation/infrastructure/waitlist-model";
import { createWaitlistReads } from "#src/modules/circulation/infrastructure/waitlist-reads";

const waitlistReferenceShape = {
  referenceId: z.string(),
  isbn: z.string(),
  title: z.string(),
  author: z.string(),
  status: z.enum(WAITLIST_STATUSES),
  joinedAt: z.iso.datetime(),
};

export const waitlistEntryViewSchema = z
  .strictObject({ ...waitlistReferenceShape, position: z.int() })
  .meta({ id: "WaitlistEntry" });

export type WaitlistEntryView = z.infer<typeof waitlistEntryViewSchema>;

const closedWaitlistEntryViewSchema = z
  .strictObject({ ...waitlistReferenceShape, closedAt: z.iso.datetime().nullable() })
  .meta({ id: "ClosedWaitlistEntry" });

type ClosedWaitlistEntryView = z.infer<typeof closedWaitlistEntryViewSchema>;

export const memberWaitlistSchema = z.strictObject({
  waitlist: z.array(waitlistEntryViewSchema),
  pastWaitlist: z.array(closedWaitlistEntryViewSchema),
});

export type MemberWaitlist = z.infer<typeof memberWaitlistSchema>;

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
