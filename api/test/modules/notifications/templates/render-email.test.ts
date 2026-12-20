import { renderEmail, UnknownTemplateError } from "#src/modules/notifications/templates/render-email";

const links = { appBaseUrl: "https://library.example.org" };
const book = { title: "Dune", author: "Frank Herbert" };
const loansLink = "https://library.example.org/me/loans";

describe("renderEmail", () => {
  it("renders hold-ready with the book, the Brussels expiry and the loans link", () => {
    const { subject, text } = renderEmail("hold-ready", { ...book, holdExpiresAt: "2026-12-21T13:05:00.000Z" }, links);
    expect(subject).toContain("Dune");
    expect(text).toContain('"Dune" by Frank Herbert');
    expect(text).toContain("Monday 21 December 2026, 14:05");
    expect(text).toContain(loansLink);
  });

  it("renders hold-expired with the book and no link", () => {
    const { subject, text } = renderEmail("hold-expired", book, links);
    expect(subject).toContain("Dune");
    expect(text).toContain('"Dune" by Frank Herbert');
    expect(text).not.toContain("http");
  });

  it("renders due-soon with the due day and the loans link", () => {
    const { subject, text } = renderEmail("due-soon", { ...book, dueDate: "2026-12-24" }, links);
    expect(subject).toContain("Dune");
    expect(text).toContain("24 December 2026");
    expect(text).toContain(loansLink);
  });

  it("renders overdue with the due day and the loans link", () => {
    const { subject, text } = renderEmail("overdue", { ...book, dueDate: "2026-12-24" }, links);
    expect(subject).toContain("Dune");
    expect(text).toContain("24 December 2026");
    expect(text).toContain(loansLink);
  });

  it("renders waitlist-cancelled with the book and no link", () => {
    const { subject, text } = renderEmail("waitlist-cancelled", book, links);
    expect(subject).toContain("Dune");
    expect(text).toContain('"Dune" by Frank Herbert');
    expect(text).not.toContain("http");
  });

  it("renders password-reset with the reset url as written", () => {
    const resetUrl = "https://library.example.org/reset-password?token=abc123";
    const { subject, text } = renderEmail("password-reset", { resetUrl }, links);
    expect(subject).toBe("Reset your password");
    expect(text).toContain(resetUrl);
  });

  it("throws UnknownTemplateError for an unknown template name", () => {
    expect(() => renderEmail("welcome", book, links)).toThrow(UnknownTemplateError);
    expect(() => renderEmail("toString", book, links)).toThrow(UnknownTemplateError);
  });

  it("rejects an extra key", () => {
    expect(() => renderEmail("hold-expired", { ...book, extra: "x" }, links)).toThrow();
  });

  it("rejects a missing title", () => {
    expect(() => renderEmail("hold-expired", { author: "Frank Herbert" }, links)).toThrow();
  });

  it("rejects a due date that is not a Brussels day", () => {
    expect(() => renderEmail("due-soon", { ...book, dueDate: "24/12/2026" }, links)).toThrow();
  });

  it("rejects a hold expiry that is not an ISO instant", () => {
    expect(() => renderEmail("hold-ready", { ...book, holdExpiresAt: "tomorrow" }, links)).toThrow();
  });
});
