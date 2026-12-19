import { buildSortKey, indexWords, normaliseText, prefixKeys } from "./normalise";

export type SearchFields = {
  titleNorm: string;
  authorNorm: string;
  titlePrefixes: string[];
  authorPrefixes: string[];
  sortKey: string;
};

export function deriveSearchFields(input: { isbn: string; title: string; author: string }): SearchFields {
  const titleNorm = normaliseText(input.title);
  return {
    titleNorm,
    authorNorm: normaliseText(input.author),
    titlePrefixes: prefixKeys(indexWords(input.title)),
    authorPrefixes: prefixKeys(indexWords(input.author)),
    sortKey: buildSortKey(titleNorm, input.isbn),
  };
}
