import { LATE_FEE_CENTS_PER_DAY } from "#src/modules/wallet/domain/fees";
import { addDays, brusselsDay } from "#src/shared/brussels-time";

const HOLD_DURATION_MILLISECONDS = 48 * 3_600_000;
const LOAN_DURATION_DAYS = 21;

export function holdExpiry(now: Date): Date {
  return new Date(now.getTime() + HOLD_DURATION_MILLISECONDS);
}

export function dueDate(pickedUpAt: Date): string {
  return addDays(brusselsDay(pickedUpAt), LOAN_DURATION_DAYS);
}

export function purchaseDay(loanDueDate: string, retailPriceCents: number): string {
  return addDays(loanDueDate, Math.ceil(retailPriceCents / LATE_FEE_CENTS_PER_DAY));
}
