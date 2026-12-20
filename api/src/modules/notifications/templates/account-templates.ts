import { RESET_LINK_LIFETIME_HOURS } from "#src/modules/auth/reset-link-lifetime";
import { composeText, type EmailLinks, type RenderedEmail } from "./email-content";
import type { PasswordResetData } from "./template-data";

export class ForeignResetUrlError extends Error {
  constructor() {
    super("Reset url does not belong to the application origin");
    this.name = "ForeignResetUrlError";
  }
}

export function renderPasswordReset(data: PasswordResetData, links: EmailLinks): RenderedEmail {
  if (new URL(data.resetUrl).origin !== new URL(links.appBaseUrl).origin) throw new ForeignResetUrlError();
  return {
    subject: "Reset your password",
    text: composeText([
      "We received a request to reset the password of your account.",
      `Choose a new password here: ${data.resetUrl}`,
      `The link works once and expires in ${String(RESET_LINK_LIFETIME_HOURS)} hour.`,
      "If you did not ask for it, you can ignore this email.",
    ]),
  };
}
