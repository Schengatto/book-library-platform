import type { Expectation } from "./verdict";
import type { Vocabulary } from "./vocabulary";
import type { SearchFilters } from "#src/modules/catalogue/search/search-types";

export interface TypicalQuery {
  name: string;
  expectation: Expectation;
  filters: SearchFilters;
  driverKey: string;
  secondPage: boolean;
}

const PREFIX_LENGTH = 10;

function titleKey(word: string): string {
  return `titlePrefixes:${word.slice(0, PREFIX_LENGTH)}`;
}

function authorKey(word: string): string {
  return `authorPrefixes:${word.slice(0, PREFIX_LENGTH)}`;
}

export function buildTypicalQueries(vocabulary: Vocabulary): TypicalQuery[] {
  const rareTitleWord = vocabulary.findTitleWord({ fromRank: 30_000, toRank: 50_000, minLength: 6, maxLength: 9 });
  const commonTitleWord = vocabulary.findTitleWord({ fromRank: 5, toRank: 60, minLength: 5, maxLength: 7 });
  const secondCommonWord = vocabulary.findTitleWord({ fromRank: 60, toRank: 200, minLength: 4, maxLength: 4 });
  const selectiveTitleWord = vocabulary.findTitleWord({ fromRank: 3_000, toRank: 8_000, minLength: 8, maxLength: 9 });
  const pagedTitleWord = vocabulary.findTitleWord({ fromRank: 1_000, toRank: 4_000, minLength: 6, maxLength: 9 });
  const commonAuthorWord = vocabulary.findAuthorWord({ fromRank: 5, toRank: 60, minLength: 4, maxLength: 6 });
  const rareAuthorWord = vocabulary.findAuthorWord({ fromRank: 10_000, toRank: 20_000, minLength: 5, maxLength: 9 });
  const longCommonWord = vocabulary.findTitleWord({ fromRank: 0, toRank: 200, minLength: 9, maxLength: 10 });
  const adversarialRareWord = vocabulary.findTitleWord({ fromRank: 30_000, toRank: 50_000, minLength: 5, maxLength: 7 });
  return [
    { name: "rare word", expectation: "selective", filters: { title: rareTitleWord }, driverKey: titleKey(rareTitleWord), secondPage: false },
    { name: "common word", expectation: "adversarial", filters: { title: commonTitleWord }, driverKey: titleKey(commonTitleWord), secondPage: false },
    {
      name: "two words",
      expectation: "adversarial",
      filters: { title: `${commonTitleWord} ${secondCommonWord}` },
      driverKey: titleKey(commonTitleWord),
      secondPage: false,
    },
    {
      name: "title with author",
      expectation: "selective",
      filters: { title: selectiveTitleWord, author: commonAuthorWord },
      driverKey: titleKey(selectiveTitleWord),
      secondPage: false,
    },
    {
      name: "title with year",
      expectation: "selective",
      filters: { title: selectiveTitleWord, yearFrom: 1950, yearTo: 2000 },
      driverKey: titleKey(selectiveTitleWord),
      secondPage: false,
    },
    { name: "author only", expectation: "selective", filters: { author: rareAuthorWord }, driverKey: authorKey(rareAuthorWord), secondPage: false },
    { name: "year only", expectation: "selective", filters: { yearFrom: 1990, yearTo: 1992 }, driverKey: "year", secondPage: false },
    { name: "second page", expectation: "selective", filters: { title: pagedTitleWord }, driverKey: titleKey(pagedTitleWord), secondPage: true },
    {
      name: "adversarial: long common word plus rare word",
      expectation: "adversarial",
      filters: { title: `${longCommonWord} ${adversarialRareWord}` },
      driverKey: titleKey(longCommonWord),
      secondPage: false,
    },
  ];
}
