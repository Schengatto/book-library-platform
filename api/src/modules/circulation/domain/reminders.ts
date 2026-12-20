import { addDays } from "#src/shared/brussels-time";

const DUE_SOON_DAYS_BEFORE_DUE_DATE = 2;
const OVERDUE_DAYS_AFTER_DUE_DATE = 7;

export interface DueSoonWindow {
  from: string;
  to: string;
}

export interface ReminderBook {
  title: string;
  author: string;
  dueDate: string;
}

export interface ReminderEvent {
  eventKey: string;
  event: "DueSoon" | "Overdue";
  template: "due-soon" | "overdue";
  data: Record<keyof ReminderBook, string>;
}

export function dueSoonWindow(today: string): DueSoonWindow {
  return { from: today, to: addDays(today, DUE_SOON_DAYS_BEFORE_DUE_DATE) };
}

export function overdueCutoff(today: string): string {
  return addDays(today, -OVERDUE_DAYS_AFTER_DUE_DATE);
}

export function dueSoonEvent(borrowingId: string, book: ReminderBook): ReminderEvent {
  return { eventKey: `due-soon:${borrowingId}`, event: "DueSoon", template: "due-soon", data: book };
}

export function overdueEvent(borrowingId: string, book: ReminderBook): ReminderEvent {
  return { eventKey: `overdue-7d:${borrowingId}`, event: "Overdue", template: "overdue", data: book };
}
