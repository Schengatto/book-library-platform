const DIGITS_ONLY_PATTERN = /^\d+$/;

export interface ParsedYear {
  year: number | null;
  invalidRaw: string | null;
}

export function parseYear(raw: string): ParsedYear {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { year: null, invalidRaw: null };
  }
  const year = Number(trimmed);
  if (!DIGITS_ONLY_PATTERN.test(trimmed) || !Number.isSafeInteger(year)) {
    return { year: null, invalidRaw: raw };
  }
  return { year: year > 0 ? year : null, invalidRaw: null };
}
