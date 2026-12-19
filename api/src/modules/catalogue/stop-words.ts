// Articles and prepositions too common to narrow a search: dropped from titles and authors before indexing and querying.
export const STOP_WORDS: ReadonlySet<string> = new Set([
  "the", "of", "and", "an", "to", "in", "on", "for", "at", "by", "with", "from",
  "de", "du", "des", "la", "le", "les", "et", "un", "une",
  "der", "die", "das", "den", "dem", "und", "ein", "eine",
  "het", "een", "en", "van",
  "il", "lo", "gli", "el", "los", "las", "di", "del",
]);
