const SUFFIX_BY_LAST_DIGIT = new Map([
  [1, "st"],
  [2, "nd"],
  [3, "rd"],
]);

const TEEN_RANGE_START = 11;
const TEEN_RANGE_END = 13;

export function ordinal(value: number): string {
  const lastTwoDigits = value % 100;
  const isTeen = lastTwoDigits >= TEEN_RANGE_START && lastTwoDigits <= TEEN_RANGE_END;
  const suffix = isTeen ? undefined : SUFFIX_BY_LAST_DIGIT.get(value % 10);
  return `${String(value)}${suffix ?? "th"}`;
}
