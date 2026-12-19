const CENTS_PER_EURO = 100;

export function formatEuros(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absoluteCents = Math.abs(cents);
  const euros = Math.trunc(absoluteCents / CENTS_PER_EURO);
  const remainder = String(absoluteCents % CENTS_PER_EURO).padStart(2, "0");
  return `${sign}€${String(euros)}.${remainder}`;
}
