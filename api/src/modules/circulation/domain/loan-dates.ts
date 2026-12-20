import { maxLateDays } from "#src/modules/wallet/domain/late-fees";
import { addDays, brusselsDay } from "#src/shared/brussels-time";

export const HOLD_DURATION_HOURS = 48;
const HOLD_DURATION_MILLISECONDS = HOLD_DURATION_HOURS * 3_600_000;
const LOAN_DURATION_DAYS = 21;

export function holdExpiry(now: Date): Date {
  return new Date(now.getTime() + HOLD_DURATION_MILLISECONDS);
}

export function dueDate(pickedUpAt: Date): string {
  return addDays(brusselsDay(pickedUpAt), LOAN_DURATION_DAYS);
}

export function purchaseDay(loanDueDate: string, retailPriceCents: number): string {
  return addDays(loanDueDate, maxLateDays(retailPriceCents));
}
