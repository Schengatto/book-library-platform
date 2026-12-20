import type { Mailer, MailMessage } from "#src/modules/notifications/mailer";

export class RecordingMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  private pendingFailures: Error[] = [];

  failNextWith(...errors: Error[]): void {
    this.pendingFailures = [...errors];
  }

  send(message: MailMessage): Promise<void> {
    const failure = this.pendingFailures.shift();
    if (failure !== undefined) {
      return Promise.reject(failure);
    }
    this.sent.push(message);
    return Promise.resolve();
  }
}
