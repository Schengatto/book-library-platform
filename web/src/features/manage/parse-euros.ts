const EURO_AMOUNT_PATTERN = /^(\d+)(?:[.,](\d{1,2}))?$/;
const CENTS_PER_EURO = 100;
const MAX_RETAIL_PRICE_CENTS = 10_000_000;

export function parseEurosToCents(text: string): number | null {
  const match = EURO_AMOUNT_PATTERN.exec(text.trim());
  if (match === null) {
    return null;
  }
  const [, euros = "0", fraction = ""] = match;
  const cents = Number(euros) * CENTS_PER_EURO + Number(fraction.padEnd(2, "0"));
  return cents > 0 && cents <= MAX_RETAIL_PRICE_CENTS ? cents : null;
}
