export function formatLateDays(days: number): string {
  return `${String(days)} ${days === 1 ? "day" : "days"} late`;
}
