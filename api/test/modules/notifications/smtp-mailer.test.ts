import { smtpTransportOptions } from "#src/modules/notifications/smtp-mailer";

describe("smtpTransportOptions", () => {
  it("uses STARTTLS on a submission port with bounded timeouts and no file or url access", () => {
    expect(smtpTransportOptions({ host: "mailpit", port: 1025, requireTls: true })).toEqual({
      host: "mailpit",
      port: 1025,
      secure: false,
      requireTLS: true,
      disableFileAccess: true,
      disableUrlAccess: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  });

  it("uses implicit TLS on port 465 and lets a local server skip TLS", () => {
    expect(smtpTransportOptions({ host: "smtp.example", port: 465, requireTls: true })).toMatchObject({ secure: true });
    expect(smtpTransportOptions({ host: "mailpit", port: 1025, requireTls: false })).toMatchObject({
      secure: false,
      requireTLS: false,
    });
  });
});
