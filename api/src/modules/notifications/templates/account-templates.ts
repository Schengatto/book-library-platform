import { composeText, type RenderedEmail } from "./email-content";
import type { PasswordResetData } from "./template-data";

export function renderPasswordReset(data: PasswordResetData): RenderedEmail {
  return {
    subject: "Reset your password",
    text: composeText([
      "We received a request to reset the password of your account.",
      `Choose a new password here: ${data.resetUrl}`,
      "If you did not ask for it, you can ignore this email.",
    ]),
  };
}
