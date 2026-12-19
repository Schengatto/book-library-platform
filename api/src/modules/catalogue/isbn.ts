// ISBN-10 (check character may be X) or ISBN-13, digits only.
const ISBN_PATTERN = /^(\d{9}[\dX]|\d{13})$/;

export function normaliseIsbn(raw: string): string | null {
  const candidate = raw.trim().replace(/x$/, "X");
  return ISBN_PATTERN.test(candidate) ? candidate : null;
}
