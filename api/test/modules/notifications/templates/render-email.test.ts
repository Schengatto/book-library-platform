import { ZodError } from "zod";
import { ForeignResetUrlError } from "#src/modules/notifications/templates/account-templates";
import { renderEmail, UnknownTemplateError } from "#src/modules/notifications/templates/render-email";
import { formatBrusselsDateTime, formatBrusselsDay } from "#src/shared/brussels-time";

const links = { appBaseUrl: "https://library.example.org" };
const book = { title: "Dune", author: "Frank Herbert" };
const loansLink = "https://library.example.org/me/loans";
const holdExpiresAt = "2026-12-21T13:05:00.000Z";

describe("renderEmail", () => {
  it("renders hold-ready with the book, the Brussels expiry and the loans link", () => {
    const { subject, text } = renderEmail("hold-ready", { ...book, holdExpiresAt }, links);
    expect(subject).toContain("Dune");
    expect(text).toContain('"Dune" by Frank Herbert');
    expect(text).toContain(formatBrusselsDateTime(new Date(holdExpiresAt)));
    expect(text).toContain(loansLink);
  });

  it("renders hold-expired with the book and no link", () => {
    const { subject, text } = renderEmail("hold-expired", book, links);
    expect(subject).toContain("Dune");
    expect(text).toContain('"Dune" by Frank Herbert');
    expect(text).toContain("The hold fee is not refunded.");
    expect(text).not.toContain("http");
  });

  it("renders due-soon with the due day and the loans link", () => {
    const { subject, text } = renderEmail("due-soon", { ...book, dueDate: "2026-12-24" }, links);
    expect(subject).toContain("Dune");
    expect(text).toContain(formatBrusselsDay("2026-12-24"));
    expect(text).toContain(loansLink);
  });

  it("renders overdue with the due day and the loans link", () => {
    const { subject, text } = renderEmail("overdue", { ...book, dueDate: "2026-12-24" }, links);
    expect(subject).toContain("Dune");
    expect(text).toContain(formatBrusselsDay("2026-12-24"));
    expect(text).toContain(loansLink);
  });

  it("renders waitlist-cancelled with the book and no link", () => {
    const { subject, text } = renderEmail("waitlist-cancelled", book, links);
    expect(subject).toContain("Dune");
    expect(text).toContain('"Dune" by Frank Herbert');
    expect(text).not.toContain("http");
  });

  it("renders password-reset with the reset url as written", () => {
    const resetUrl = "https://library.example.org/reset-password#token=abc123";
    const { subject, text } = renderEmail("password-reset", { resetUrl }, links);
    expect(subject).toBe("Reset your password");
    expect(text).toContain(resetUrl);
    expect(text).toContain("works once and expires in 1 hour");
  });

  it("rejects a reset url of another origin", () => {
    const resetUrl = "https://evil.example.net/reset-password#token=abc123";
    expect(() => renderEmail("password-reset", { resetUrl }, links)).toThrow(ForeignResetUrlError);
  });

  it("rejects a reset url that is not http", () => {
    expect(() => renderEmail("password-reset", { resetUrl: "javascript:alert(1)" }, links)).toThrow(ZodError);
  });

  it("builds the loans link without doubling the slash of the base url", () => {
    const { text } = renderEmail("due-soon", { ...book, dueDate: "2026-12-24" }, { appBaseUrl: "https://library.example.org/" });
    expect(text).toContain(loansLink);
    expect(text).not.toContain("org//me");
  });

  it("collapses control characters of title and author into a single space", () => {
    const { subject, text } = renderEmail("hold-expired", { title: "Dune\r\nBcc: x", author: "Frank\n\nHerbert" }, links);
    expect(subject).toBe("Your hold has expired: Dune Bcc: x");
    expect(text).toContain("\"Dune Bcc: x\" by Frank Herbert");
  });

  it("throws UnknownTemplateError for an unknown template name", () => {
    expect(() => renderEmail("welcome", book, links)).toThrow(UnknownTemplateError);
    expect(() => renderEmail("toString", book, links)).toThrow(UnknownTemplateError);
  });

  it("rejects an extra key", () => {
    expect(() => renderEmail("hold-expired", { ...book, extra: "x" }, links)).toThrow(ZodError);
  });

  it("rejects a missing title", () => {
    expect(() => renderEmail("hold-expired", { author: "Frank Herbert" }, links)).toThrow(ZodError);
  });

  it("rejects a due date that is not a Brussels day", () => {
    expect(() => renderEmail("due-soon", { ...book, dueDate: "24/12/2026" }, links)).toThrow(ZodError);
  });

  it("rejects a hold expiry that is not an ISO instant", () => {
    expect(() => renderEmail("hold-ready", { ...book, holdExpiresAt: "tomorrow" }, links)).toThrow(ZodError);
  });
});
