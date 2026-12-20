import type { Connection } from "mongoose";
import { z } from "zod";
import type { RealClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import { isFinalAttempt, type JobContext, type JobHandler } from "#src/shared/queue/job-queue";
import type { Mailer } from "./mailer";
import { messageIdFor } from "./message-id";
import { isOpenOutboxStatus } from "./outbox-model";
import {
  createOutboxDeliveryRepository,
  type ClaimedOutboxRow,
  type OutboxDeliveryRepository,
} from "./outbox-delivery-repository";
import { describeSendError, EmailSendError, errorCode, errorName, OutboxRowBusyError } from "./send-error";
import { renderEmail } from "./templates/render-email";
import type { RenderedEmail } from "./templates/email-content";

const emailJobPayloadSchema = z.object({ outboxId: z.string().regex(/^[a-f\d]{24}$/i) }).strict();

export interface EmailDeliveryDependencies {
  connection: Connection;
  mailer: Mailer;
  realClock: RealClock;
  logger: Logger;
  appBaseUrl: string;
}

type RenderOutcome = { content: RenderedEmail } | { error: unknown };

export function createEmailDelivery({
  connection,
  mailer,
  realClock,
  logger,
  appBaseUrl,
}: EmailDeliveryDependencies): JobHandler {
  const repository: OutboxDeliveryRepository = createOutboxDeliveryRepository(connection);

  function tryRender(row: ClaimedOutboxRow): RenderOutcome {
    try {
      return { content: renderEmail(row.template, row.data, { appBaseUrl }) };
    } catch (error) {
      return { error };
    }
  }

  async function failPermanently(row: ClaimedOutboxRow, error: unknown, context?: JobContext): Promise<void> {
    const failed = await repository.markFailed(row._id.toString(), row.claimedUntil, describeSendError(error));
    if (!failed) return;
    logger.error(
      {
        outboxId: row._id.toString(),
        eventKey: row.eventKey,
        template: row.template,
        attemptsMade: context?.attemptsMade ?? 0,
        errorName: errorName(error),
        errorCode: errorCode(error),
      },
      "email delivery failed",
    );
  }

  async function deliver(row: ClaimedOutboxRow, context?: JobContext): Promise<void> {
    const outboxId = row._id.toString();
    if (await repository.isRecipientDeleted(row.userId)) {
      await repository.markDropped(outboxId);
      return;
    }
    const rendered = tryRender(row);
    if ("error" in rendered) {
      await failPermanently(row, rendered.error, context);
      return;
    }
    await mailer.send({ to: row.to, ...rendered.content, messageId: messageIdFor(row.eventKey) });
    await repository.markSent(outboxId, realClock.now());
  }

  async function deliverOrRelease(row: ClaimedOutboxRow, context?: JobContext): Promise<void> {
    try {
      await deliver(row, context);
    } catch (error) {
      if (context !== undefined && isFinalAttempt(context)) {
        await failPermanently(row, error, context);
      } else {
        await repository.releaseClaim(row._id.toString(), row.claimedUntil);
      }
      throw new EmailSendError(error);
    }
  }

  async function rejectUnclaimedRow(outboxId: string): Promise<void> {
    const row = await repository.findOutboxRow(outboxId);
    if (row === null || !isOpenOutboxStatus(row.status)) return;
    throw new OutboxRowBusyError(outboxId);
  }

  return async (payload, context) => {
    const parsedPayload = emailJobPayloadSchema.safeParse(payload);
    if (!parsedPayload.success) {
      logger.error({ errorName: parsedPayload.error.name }, "email job payload invalid");
      return;
    }
    const { outboxId } = parsedPayload.data;
    const row = await repository.findOutboxRow(outboxId);
    if (row === null || !isOpenOutboxStatus(row.status)) return;
    const claimedRow = await repository.claimOutboxRow(outboxId, realClock.now());
    if (claimedRow === null) return rejectUnclaimedRow(outboxId);
    await deliverOrRelease(claimedRow, context);
  };
}
