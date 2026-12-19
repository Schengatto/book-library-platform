import { STOP_WORDS } from "./stop-words";

// Shorter words are not indexed; every stored prefix starts at this length.
const MIN_WORD_LENGTH = 2;
// Longest prefix stored per word; must match the search side (build-search-query.ts).
const MAX_PREFIX_LENGTH = 10;
// Title characters kept in the sort key, before the ISBN that breaks ties.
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
    .filter((word) => word.length >= MIN_WORD_LENGTH && !STOP_WORDS.has(word));
}

function prefixesOfWord(word: string): string[] {
  const longestPrefix = Math.min(word.length, MAX_PREFIX_LENGTH);
  return Array.from({ length: longestPrefix - 1 }, (_, index) => word.slice(0, index + MIN_WORD_LENGTH));
}

export function prefixKeys(words: readonly string[]): string[] {
  return [...new Set(words.flatMap(prefixesOfWord))];
}

export function buildSortKey(titleNorm: string, isbn: string): string {
  return `${titleNorm.slice(0, SORT_KEY_TITLE_LENGTH)}\u0000${isbn}`;
}
