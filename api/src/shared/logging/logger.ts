import pino, { type Logger } from "pino";

export type { Logger };

export const redactedPaths = ["req.headers.cookie", "req.headers.authorization", "*.password"];

export function createLogger(level: string): Logger {
  return pino({ level, redact: redactedPaths });
}
