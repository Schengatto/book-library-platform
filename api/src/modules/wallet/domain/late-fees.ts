import { addDays, lateDays } from "#src/shared/brussels-time";
import { assertCents, minCents } from "#src/shared/domain/money";
import { LATE_FEE_CENTS_PER_DAY } from "./fees";

export interface LateFeeEntry {
  day: string;
  amountCents: number;
}

export interface LateFeeEntriesInput {
  dueDate: string;
  fromDay: number;
  toDay: number;
  retailPriceCents: number;
  lateFeesCents: number;
}

export function maxLateDays(retailPriceCents: number): number {
  assertCents(retailPriceCents);
  return Math.floor((retailPriceCents + LATE_FEE_CENTS_PER_DAY - 1) / LATE_FEE_CENTS_PER_DAY);
}

export function chargeableLateDays(dueDate: string, retailPriceCents: number, now: Date): number {
  return Math.min(lateDays(dueDate, now), maxLateDays(retailPriceCents));
}

export function accruedLateFee(lateDays: number, retailPriceCents: number): number {
  return minCents(LATE_FEE_CENTS_PER_DAY * lateDays, retailPriceCents);
}

export function lateFeeEntries(input: LateFeeEntriesInput): LateFeeEntry[] {
  const { dueDate, fromDay, toDay, retailPriceCents } = input;
  const entries: LateFeeEntry[] = [];
  let feesSoFarCents = assertCents(input.lateFeesCents);
  for (let lateDay = fromDay; lateDay <= toDay; lateDay += 1) {
    const amountCents = minCents(LATE_FEE_CENTS_PER_DAY, retailPriceCents - feesSoFarCents);
    if (amountCents <= 0) {
      break;
    }
    entries.push({ day: addDays(dueDate, lateDay), amountCents });
    feesSoFarCents += amountCents;
  }
  return entries;
}
