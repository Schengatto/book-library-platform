import { MIN_YEAR } from "#src/modules/catalogue/schemas";

const DIGITS_ONLY_PATTERN = /^\d+$/;
const UNKNOWN_YEAR = 0;

export interface ParsedYear {
  year: number | null;
  invalidRaw: string | null;
}

export function parseYear(raw: string, currentYear: number): ParsedYear {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { year: null, invalidRaw: null };
  }
  const year = Number(trimmed);
  if (!DIGITS_ONLY_PATTERN.test(trimmed) || !Number.isSafeInteger(year)) {
    return { year: null, invalidRaw: raw };
  }
  if (year === UNKNOWN_YEAR) {
    return { year: null, invalidRaw: null };
  }
  if (year < MIN_YEAR || year > currentYear) {
    return { year: null, invalidRaw: raw };
  }
  return { year, invalidRaw: null };
}
