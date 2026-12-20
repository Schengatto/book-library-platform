import { createTransport, type Transporter } from "nodemailer";
import type { Mailer, MailMessage } from "./mailer";

const SENDER = "Library <no-reply@library.local>";
const CONNECTION_TIMEOUT_MS = 10_000;
const GREETING_TIMEOUT_MS = 10_000;
const SOCKET_TIMEOUT_MS = 30_000;

export interface SmtpEndpoint {
  host: string;
  port: number;
}

export function smtpTransportOptions({ host, port }: SmtpEndpoint) {
  return {
    host,
    port,
    secure: false,
    connectionTimeout: CONNECTION_TIMEOUT_MS,
    greetingTimeout: GREETING_TIMEOUT_MS,
    socketTimeout: SOCKET_TIMEOUT_MS,
  };
}

export function createSmtpMailer(endpoint: SmtpEndpoint): Mailer {
  const transport: Transporter = createTransport(smtpTransportOptions(endpoint));
  return {
    async send(message: MailMessage): Promise<void> {
      await transport.sendMail({ from: SENDER, ...message });
    },
  };
}
