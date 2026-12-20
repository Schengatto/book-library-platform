const MAX_DESCRIPTION_LENGTH = 200;

export class OutboxRowBusyError extends Error {
  constructor(outboxId: string) {
    super(`Outbox row ${outboxId} is claimed by another worker`);
    this.name = "OutboxRowBusyError";
  }
}

function readField(error: unknown, field: string): string | number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const value = (error as Record<string, unknown>)[field];
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}

export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

export function errorCode(error: unknown): string | number | undefined {
  return readField(error, "code");
}

export function describeSendError(error: unknown): string {
  return [errorName(error), errorCode(error), readField(error, "responseCode")]
    .filter((part) => part !== undefined)
    .join(" ")
    .slice(0, MAX_DESCRIPTION_LENGTH);
}

export class EmailSendError extends Error {
  readonly code: string | number | undefined;

  constructor(cause: unknown) {
    super(describeSendError(cause));
    this.name = "EmailSendError";
    this.code = errorCode(cause);
  }
}
