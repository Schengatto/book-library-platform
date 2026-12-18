import pino, { type Logger } from "pino";

export type { Logger };

export const redactedPaths = [
  "req.headers.cookie",
  "req.headers.authorization",
  'res.headers["set-cookie"]',
  "req.body.password",
  "req.body.token",
  "*.password",
];

export function createLogger(level: string): Logger {
  return pino({ level, redact: redactedPaths });
}
