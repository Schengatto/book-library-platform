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

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

function nameAt(names: string[], oneBasedPosition: number): string {
  const name = names[oneBasedPosition - 1];
  if (name === undefined) throw new RangeError(`No name at position ${String(oneBasedPosition)}`);
  return name;
}

export function formatBrusselsDay(day: string): string {
  const date = Temporal.PlainDate.from(day);
  return `${String(date.day)} ${nameAt(MONTH_NAMES, date.month)} ${String(date.year)}`;
}

export function formatBrusselsDateTime(instant: Date): string {
  const dateTime = toBrusselsDateTime(instant);
  const weekday = nameAt(WEEKDAY_NAMES, dateTime.dayOfWeek);
  const time = `${twoDigits(dateTime.hour)}:${twoDigits(dateTime.minute)}`;
  return `${weekday} ${formatBrusselsDay(dateTime.toPlainDate().toString())}, ${time}`;
}
