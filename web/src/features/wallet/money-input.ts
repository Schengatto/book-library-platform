const EURO_INPUT_PATTERN = /^(\d{1,3})(?:\.(\d{2}))?$/;
const CENTS_PER_EURO = 100;

export const MIN_TOP_UP_CENTS = 100;
export const MAX_TOP_UP_CENTS = 50_000;
export const TOP_UP_RANGE_MESSAGE = "Enter an amount between 1.00 and 500.00";

export function parseEuroInput(input: string): number | null {
  const match = EURO_INPUT_PATTERN.exec(input);
  if (match === null) {
    return null;
  }
  const [, euros = "0", cents = "00"] = match;
  const amountCents = Number(euros) * CENTS_PER_EURO + Number(cents);
  return amountCents >= MIN_TOP_UP_CENTS && amountCents <= MAX_TOP_UP_CENTS ? amountCents : null;
}
