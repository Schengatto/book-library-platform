import type { z } from "zod";
import { renderPasswordReset } from "./account-templates";
import {
  renderDueSoon,
  renderHoldExpired,
  renderHoldReady,
  renderOverdue,
  renderWaitlistCancelled,
} from "./circulation-templates";
import type { EmailLinks, RenderedEmail } from "./email-content";
import {
  dueSoonDataSchema,
  holdExpiredDataSchema,
  holdReadyDataSchema,
  overdueDataSchema,
  passwordResetDataSchema,
  waitlistCancelledDataSchema,
} from "./template-data";

export class UnknownTemplateError extends Error {
  constructor(template: string) {
    super(`Unknown email template: ${template}`);
    this.name = "UnknownTemplateError";
  }
}

function defineTemplate<Schema extends z.ZodType>(
  schema: Schema,
  render: (data: z.infer<Schema>, links: EmailLinks) => RenderedEmail,
) {
  return (data: unknown, links: EmailLinks): RenderedEmail => render(schema.parse(data), links);
}

const renderers = {
  "hold-ready": defineTemplate(holdReadyDataSchema, renderHoldReady),
  "hold-expired": defineTemplate(holdExpiredDataSchema, renderHoldExpired),
  "due-soon": defineTemplate(dueSoonDataSchema, renderDueSoon),
  overdue: defineTemplate(overdueDataSchema, renderOverdue),
  "waitlist-cancelled": defineTemplate(waitlistCancelledDataSchema, renderWaitlistCancelled),
  "password-reset": defineTemplate(passwordResetDataSchema, renderPasswordReset),
};

export type TemplateName = keyof typeof renderers;

function isTemplateName(template: string): template is TemplateName {
  return Object.hasOwn(renderers, template);
}

export function renderEmail(template: string, data: unknown, links: EmailLinks): RenderedEmail {
  if (!isTemplateName(template)) throw new UnknownTemplateError(template);
  return renderers[template](data, links);
}
