const brusselsDateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const brusselsDayMonthFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  day: "numeric",
  month: "short",
});

const brusselsTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const plainDateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatBrusselsDate(isoInstant: string): string {
  return brusselsDateFormat.format(new Date(isoInstant));
}

export function formatBrusselsDateTime(isoInstant: string): string {
  const instant = new Date(isoInstant);
  return `${brusselsDayMonthFormat.format(instant)} ${brusselsTimeFormat.format(instant)}`;
}

export function formatPlainDate(isoDate: string): string {
  return plainDateFormat.format(new Date(isoDate));
}
