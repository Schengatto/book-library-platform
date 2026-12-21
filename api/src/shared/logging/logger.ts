import pino, { type Logger } from "pino";

export type { Logger };

export const redactedPaths = [
  "req.headers.cookie",
  "req.headers.authorization",
  'req.headers["x-signature"]',
  'res.headers["set-cookie"]',
  "req.body.password",
  "req.body.token",
  "*.password",
  "err.raw",
  "err.record",
  "err.columns",
];

export function createLogger(level: string): Logger {
  return pino({ level, redact: redactedPaths });
}
