import type { Connection } from "mongoose";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { OUTBOX_MODEL, type OutboxRecord, type OutboxStatus } from "#src/modules/notifications/outbox-model";

export const OUTBOX_FIXTURE_APP_BASE_URL = "http://localhost:8080";
export const OUTBOX_FIXTURE_NOW = new Date("2027-03-01T10:00:00Z");
export const OUTBOX_FIXTURE_ADDRESS = "anna.rossi@library.test";
export const OUTBOX_FIXTURE_RESET_URL = `${OUTBOX_FIXTURE_APP_BASE_URL}/reset?token=secret-token`;

export interface OutboxFixtureOptions {
  status?: OutboxStatus;
  template?: string;
  data?: Record<string, unknown>;
  claimedUntil?: Date | null;
  enqueuedAt?: Date | null;
  recipient?: "active" | "deleted" | "missing";
}

export interface OutboxFixture {
  outboxId: string;
  eventKey: string;
  userId: string;
}

let fixtureCounter = 0;

export async function createOutboxFixture(
  connection: Connection,
  {
    status = "QUEUED",
    template = "password-reset",
    data = { resetUrl: OUTBOX_FIXTURE_RESET_URL },
    claimedUntil = null,
    enqueuedAt = null,
    recipient = "active",
  }: OutboxFixtureOptions = {},
): Promise<OutboxFixture> {
  fixtureCounter += 1;
  const eventKey = `password-reset:fixture-${String(fixtureCounter)}`;
  const user = new (connection.model(USER_MODEL))({
    role: "MEMBER",
    email: `fixture-${String(fixtureCounter)}@library.test`,
    deletedAt: recipient === "deleted" ? OUTBOX_FIXTURE_NOW : null,
  });
  if (recipient !== "missing") await user.save();
  const outboxRow = await connection.model<OutboxRecord>(OUTBOX_MODEL).create({
    eventKey,
    event: "PasswordResetRequested",
    userId: user._id,
    to: OUTBOX_FIXTURE_ADDRESS,
    template,
    data,
    status,
    claimedUntil,
    enqueuedAt,
    createdAt: OUTBOX_FIXTURE_NOW,
  });
  return { outboxId: outboxRow.id, eventKey, userId: user.id as string };
}

export function readOutboxRow(connection: Connection, outboxId: string) {
  return connection.model<OutboxRecord>(OUTBOX_MODEL).findById(outboxId).lean().exec();
}
