export const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

export function isObjectIdString(value: string): boolean {
  return OBJECT_ID_PATTERN.test(value);
}
