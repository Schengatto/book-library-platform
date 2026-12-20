import { Writable } from "node:stream";
import pino from "pino";
import type { Mailer, MailMessage } from "#src/modules/notifications/mailer";

export function createLogCapture() {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(String(chunk));
      callback();
    },
  });
  return { lines, logger: pino({ level: "info" }, sink) };
}

export class GatedMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  readonly sendStarted: Promise<void>;
  private markSendStarted!: () => void;
  private openGate!: (failure: Error | undefined) => void;
  private readonly gate: Promise<Error | undefined>;

  constructor() {
    this.sendStarted = new Promise((resolve) => {
      this.markSendStarted = resolve;
    });
    this.gate = new Promise((resolve) => {
      this.openGate = resolve;
    });
  }

  release(failure?: Error): void {
    this.openGate(failure);
  }

  async send(message: MailMessage): Promise<void> {
    this.markSendStarted();
    const failure = await this.gate;
    if (failure !== undefined) throw failure;
    this.sent.push(message);
  }
}
