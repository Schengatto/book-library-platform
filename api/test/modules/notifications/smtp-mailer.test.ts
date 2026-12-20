import { smtpTransportOptions } from "#src/modules/notifications/smtp-mailer";

describe("smtpTransportOptions", () => {
  it("uses plain SMTP with bounded timeouts", () => {
    expect(smtpTransportOptions({ host: "mailpit", port: 1025 })).toEqual({
      host: "mailpit",
      port: 1025,
      secure: false,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  });
});
