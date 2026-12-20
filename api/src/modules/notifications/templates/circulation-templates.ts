import { HOLD_DURATION_HOURS } from "#src/modules/circulation/domain/loan-dates";
import { formatBrusselsDateTime, formatBrusselsDay } from "#src/shared/brussels-time";
import { bookLabel, composeText, myLoansLink, singleLine, type EmailLinks, type RenderedEmail } from "./email-content";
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
    subject: `Your hold is ready: ${singleLine(data.title)}`,
    text: composeText([
      `${bookLabel(data)} is ready for you to pick up at the desk.`,
      `The hold lasts until ${expiresAt}. After that the copy goes back on the shelf.`,
      `See your loans: ${myLoansLink(links)}`,
    ]),
  };
}

export function renderHoldExpired(data: HoldExpiredData): RenderedEmail {
  return {
    subject: `Your hold has expired: ${singleLine(data.title)}`,
    text: composeText([
      `Your hold on ${bookLabel(data)} has expired, because the copy was not picked up within ${String(HOLD_DURATION_HOURS)} hours.`,
      "The hold fee is not refunded.",
    ]),
  };
}

export function renderDueSoon(data: DueSoonData, links: EmailLinks): RenderedEmail {
  return {
    subject: `Due soon: ${singleLine(data.title)}`,
    text: composeText([
      `${bookLabel(data)} is due on ${formatBrusselsDay(data.dueDate)}.`,
      "Return it on time to avoid late fees.",
      `See your loans: ${myLoansLink(links)}`,
    ]),
  };
}

export function renderOverdue(data: OverdueData, links: EmailLinks): RenderedEmail {
  return {
    subject: `Overdue: ${singleLine(data.title)}`,
    text: composeText([
      `${bookLabel(data)} was due on ${formatBrusselsDay(data.dueDate)} and is now overdue.`,
      "Late fees keep accruing until you return it, or until they reach the retail price of the book and the book becomes yours.",
      `See your loans: ${myLoansLink(links)}`,
    ]),
  };
}

export function renderWaitlistCancelled(data: WaitlistCancelledData): RenderedEmail {
  return {
    subject: `Waitlist cancelled: ${singleLine(data.title)}`,
    text: composeText([
      `Your place on the waitlist for ${bookLabel(data)} is cancelled, because the book was removed from the catalogue.`,
    ]),
  };
}
