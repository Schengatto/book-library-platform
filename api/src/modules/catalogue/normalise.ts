import { STOP_WORDS } from "./stop-words";

const MIN_INDEXED_WORD_LENGTH = 2;
export const MAX_INDEXED_PREFIX_LENGTH = 10;
const SORT_KEY_TITLE_LENGTH = 40;

export function normaliseText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function indexWords(text: string): string[] {
  return normaliseText(text)
    .split(" ")
    .filter((word) => word.length >= MIN_INDEXED_WORD_LENGTH && !STOP_WORDS.has(word));
}

function prefixesOfWord(word: string): string[] {
  const longestPrefix = Math.min(word.length, MAX_INDEXED_PREFIX_LENGTH);
  return Array.from({ length: longestPrefix - 1 }, (_, index) => word.slice(0, index + MIN_INDEXED_WORD_LENGTH));
}

export function prefixKeys(words: readonly string[]): string[] {
  return [...new Set(words.flatMap(prefixesOfWord))];
}

export function buildSortKey(titleNorm: string, isbn: string): string {
  return `${titleNorm.slice(0, SORT_KEY_TITLE_LENGTH)}\u0000${isbn}`;
}
