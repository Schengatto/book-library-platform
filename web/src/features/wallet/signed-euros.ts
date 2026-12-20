import { formatEuros } from "#src/components/format-euros";

export function formatSignedEuros(cents: number): string {
  return cents > 0 ? `+${formatEuros(cents)}` : formatEuros(cents);
}
