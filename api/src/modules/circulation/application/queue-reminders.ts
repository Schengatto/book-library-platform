import type { Connection } from "mongoose";
import {
  dueSoonEvent,
  dueSoonWindow,
  overdueCutoff,
  overdueEvent,
  type ReminderEvent,
} from "#src/modules/circulation/domain/reminders";
import { writeOutboxEvent } from "#src/modules/notifications/outbox-writer";
import {
  createReminderRepository,
  type ReminderCandidate,
  type ReminderFlag,
  type ReminderPosition,
  type ReminderRepository,
} from "#src/modules/circulation/infrastructure/reminder-repository";
import { brusselsDay } from "#src/shared/brussels-time";
import type { BusinessClock } from "#src/shared/clock/business-clock";

export const REMINDER_BATCH_SIZE = 100;

export interface QueueRemindersDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type QueueReminders = () => Promise<number>;

interface ReminderKind {
  flag: ReminderFlag;
  findBatch(
    repository: ReminderRepository,
    today: string,
    after: ReminderPosition | null,
  ): Promise<ReminderCandidate[]>;
  toEvent(candidate: ReminderCandidate): ReminderEvent;
}

const dueSoonKind: ReminderKind = {
  flag: "dueSoonQueued",
  findBatch: (repository, today, after) =>
    repository.findDueSoon(dueSoonWindow(today), REMINDER_BATCH_SIZE, after),
  toEvent: ({ id, title, author, dueDate }) => dueSoonEvent(id.toHexString(), { title, author, dueDate }),
};

const overdueKind: ReminderKind = {
  flag: "overdueQueued",
  findBatch: (repository, today, after) => repository.findOverdue(overdueCutoff(today), REMINDER_BATCH_SIZE, after),
  toEvent: ({ id, title, author, dueDate }) => overdueEvent(id.toHexString(), { title, author, dueDate }),
};

function createQueueReminders(
  { connection, businessClock }: QueueRemindersDependencies,
  kind: ReminderKind,
): QueueReminders {
  const reminders = createReminderRepository(connection);

  const queueOne = (candidate: ReminderCandidate, now: Date): Promise<boolean> =>
    connection.transaction(async (session) => {
      if (!(await reminders.markQueued(session, candidate.id, kind.flag))) {
        return false;
      }
      const email = await reminders.findMemberEmail(session, candidate.memberId);
      if (email === null) {
        throw new Error("A member with an active loan has no email");
      }
      await writeOutboxEvent(connection, session, {
        ...kind.toEvent(candidate),
        userId: candidate.memberId,
        to: email,
        createdAt: now,
      });
      return true;
    });

  return async () => {
    const now = businessClock.now();
    const today = brusselsDay(now);
    const failures: unknown[] = [];
    let queuedCount = 0;
    let position: ReminderPosition | null = null;

    for (;;) {
      const batch = await kind.findBatch(reminders, today, position);
      for (const candidate of batch) {
        await queueOne(candidate, now).then(
          (queued) => {
            queuedCount += queued ? 1 : 0;
          },
          (error: unknown) => {
            failures.push(error);
          },
        );
      }
      const last = batch.at(-1);
      if (!last || batch.length < REMINDER_BATCH_SIZE) {
        break;
      }
      position = { dueDate: last.dueDate, id: last.id };
    }

    if (failures.length > 0) {
      throw new AggregateError(failures, `${String(failures.length)} reminders failed to queue`);
    }
    return queuedCount;
  };
}

export function createQueueDueSoonReminders(dependencies: QueueRemindersDependencies): QueueReminders {
  return createQueueReminders(dependencies, dueSoonKind);
}

export function createQueueOverdueReminders(dependencies: QueueRemindersDependencies): QueueReminders {
  return createQueueReminders(dependencies, overdueKind);
}
