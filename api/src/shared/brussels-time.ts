const BRUSSELS_ZONE = "Europe/Brussels";

function toBrusselsDateTime(instant: Date): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime()).toZonedDateTimeISO(BRUSSELS_ZONE);
}

export function brusselsYear(instant: Date): number {
  return toBrusselsDateTime(instant).year;
}

export function brusselsDay(instant: Date): string {
  return toBrusselsDateTime(instant).toPlainDate().toString();
}

export function lateDays(dueDate: string, instant: Date): number {
  const daysPastDue = Temporal.PlainDate.from(dueDate).until(toBrusselsDateTime(instant).toPlainDate(), {
    largestUnit: "days",
  }).days;
  return Math.max(0, daysPastDue);
}

export function addDays(day: string, days: number): string {
  return Temporal.PlainDate.from(day).add({ days }).toString();
}
