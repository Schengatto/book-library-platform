import { createTransport, type Transporter } from "nodemailer";
import type { Mailer, MailMessage } from "./mailer";

const SENDER = "Library <no-reply@library.local>";
const CONNECTION_TIMEOUT_MS = 10_000;
const GREETING_TIMEOUT_MS = 10_000;
const SOCKET_TIMEOUT_MS = 30_000;
const IMPLICIT_TLS_PORT = 465;

export interface SmtpEndpoint {
  host: string;
  port: number;
  requireTls: boolean;
}

export function smtpTransportOptions({ host, port, requireTls }: SmtpEndpoint) {
  return {
    host,
    port,
    secure: port === IMPLICIT_TLS_PORT,
    requireTLS: requireTls,
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: CONNECTION_TIMEOUT_MS,
    greetingTimeout: GREETING_TIMEOUT_MS,
    socketTimeout: SOCKET_TIMEOUT_MS,
  };
}

export function createSmtpMailer(endpoint: SmtpEndpoint): Mailer {
  const transport: Transporter = createTransport(smtpTransportOptions(endpoint));
  return {
    async send({ to, subject, text, messageId }: MailMessage): Promise<void> {
      await transport.sendMail({ from: SENDER, to, subject, text, messageId });
    },
  };
}
