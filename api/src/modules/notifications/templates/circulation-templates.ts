import { formatBrusselsDateTime, formatBrusselsDay } from "#src/shared/brussels-time";
import { composeText, myLoansLink, type EmailLinks, type RenderedEmail } from "./email-content";
import type {
  DueSoonData,
  HoldExpiredData,
  HoldReadyData,
  OverdueData,
  WaitlistCancelledData,
} from "./template-data";

export function renderHoldReady(data: HoldReadyData, links: EmailLinks): RenderedEmail {
  const expiresAt = formatBrusselsDateTime(new Date(data.holdExpiresAt));
  return {
    subject: `Your hold is ready: ${data.title}`,
    text: composeText([
      `"${data.title}" by ${data.author} is ready for you to pick up at the desk.`,
      `The hold lasts until ${expiresAt}. After that the copy goes back on the shelf.`,
      `See your loans: ${myLoansLink(links)}`,
    ]),
  };
}

export function renderHoldExpired(data: HoldExpiredData): RenderedEmail {
  return {
    subject: `Your hold has expired: ${data.title}`,
    text: composeText([
      `Your hold on "${data.title}" by ${data.author} has expired, because the copy was not picked up within 48 hours.`,
    ]),
  };
}

export function renderDueSoon(data: DueSoonData, links: EmailLinks): RenderedEmail {
  return {
    subject: `Due soon: ${data.title}`,
    text: composeText([
      `"${data.title}" by ${data.author} is due on ${formatBrusselsDay(data.dueDate)}.`,
      `Return it on time to avoid late fees.`,
      `See your loans: ${myLoansLink(links)}`,
    ]),
  };
}

export function renderOverdue(data: OverdueData, links: EmailLinks): RenderedEmail {
  return {
    subject: `Overdue: ${data.title}`,
    text: composeText([
      `"${data.title}" by ${data.author} was due on ${formatBrusselsDay(data.dueDate)} and is now overdue.`,
      `Late fees keep accruing until you return it.`,
      `See your loans: ${myLoansLink(links)}`,
    ]),
  };
}

export function renderWaitlistCancelled(data: WaitlistCancelledData): RenderedEmail {
  return {
    subject: `Waitlist cancelled: ${data.title}`,
    text: composeText([
      `Your place on the waitlist for "${data.title}" by ${data.author} is cancelled, because the book was removed from the catalogue.`,
    ]),
  };
}
