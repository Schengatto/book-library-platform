import type { ClientSession, Connection } from "mongoose";
import { writeOutboxEvent } from "#src/modules/notifications/outbox-writer";
import type { StoredBorrowing } from "./borrowing-model";
import type { CancelledWaitlistEntry } from "./waitlist-repository";

export function writeWaitlistCancelled(
  connection: Connection,
  session: ClientSession,
  entry: CancelledWaitlistEntry,
  memberEmail: string,
  now: Date,
): Promise<void> {
  return writeOutboxEvent(connection, session, {
    eventKey: `waitlist-cancelled:${entry._id.toHexString()}`,
    event: "WaitlistCancelled",
    userId: entry.memberId,
    to: memberEmail,
    template: "waitlist-cancelled",
    data: { title: entry.title, author: entry.author },
    createdAt: now,
  });
}

export function writeHoldPlaced(
  connection: Connection,
  session: ClientSession,
  borrowing: StoredBorrowing,
  memberEmail: string,
  now: Date,
): Promise<void> {
  return writeOutboxEvent(connection, session, {
    eventKey: `hold-ready:${borrowing._id.toHexString()}`,
    event: "HoldPlaced",
    userId: borrowing.memberId,
    to: memberEmail,
    template: "hold-ready",
    data: { title: borrowing.title, author: borrowing.author, holdExpiresAt: borrowing.holdExpiresAt.toISOString() },
    createdAt: now,
  });
}

export function writeHoldExpired(
  connection: Connection,
  session: ClientSession,
  borrowing: StoredBorrowing,
  memberEmail: string,
  now: Date,
): Promise<void> {
  return writeOutboxEvent(connection, session, {
    eventKey: `hold-expired:${borrowing._id.toHexString()}`,
    event: "HoldExpired",
    userId: borrowing.memberId,
    to: memberEmail,
    template: "hold-expired",
    data: { title: borrowing.title, author: borrowing.author },
    createdAt: now,
  });
}
