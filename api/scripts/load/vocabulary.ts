import { STOP_WORDS } from "#src/modules/catalogue/stop-words";

const CONSONANTS = "bcdfghjklmnprstvz";
const VOWELS = "aeiou";
const TITLE_VOCABULARY_SIZE = 50_000;
const AUTHOR_VOCABULARY_SIZE = 20_000;
const MIN_TITLE_WORDS = 2;
const MAX_TITLE_WORDS = 6;
const MIN_AUTHOR_WORDS = 2;
const MAX_AUTHOR_WORDS = 3;
const MIN_SYLLABLES = 2;
const MAX_SYLLABLES = 6;

export interface WordCriteria {
  fromRank: number;
  toRank: number;
  minLength: number;
  maxLength: number;
}

export interface Vocabulary {
  drawTitle(): string;
  drawAuthor(): string;
  findTitleWord(criteria: WordCriteria): string;
  findAuthorWord(criteria: WordCriteria): string;
}

interface ZipfWords {
  words: string[];
  cumulativeWeights: Float64Array;
}

export type RandomSource = () => number;

export function createRandomSource(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom(source: string, random: RandomSource): string {
  return source.charAt(Math.floor(random() * source.length));
}

function composeWord(random: RandomSource): string {
  const syllableCount = MIN_SYLLABLES + Math.floor(random() * (MAX_SYLLABLES - MIN_SYLLABLES + 1));
  const syllables = Array.from({ length: syllableCount }, () => pickFrom(CONSONANTS, random) + pickFrom(VOWELS, random));
  const closing = random() < 0.4 ? pickFrom(CONSONANTS, random) : "";
  return syllables.join("") + closing;
}

function buildZipfWords(size: number, random: RandomSource, taken: Set<string>): ZipfWords {
  const words: string[] = [];
  while (words.length < size) {
    const word = composeWord(random);
    if (taken.has(word) || STOP_WORDS.has(word)) {
      continue;
    }
    taken.add(word);
    words.push(word);
  }
  const cumulativeWeights = new Float64Array(size);
  let runningTotal = 0;
  for (let rank = 0; rank < size; rank += 1) {
    runningTotal += 1 / (rank + 1);
    cumulativeWeights[rank] = runningTotal;
  }
  return { words, cumulativeWeights };
}

function drawWord({ words, cumulativeWeights }: ZipfWords, random: RandomSource): string {
  const target = random() * (cumulativeWeights[cumulativeWeights.length - 1] ?? 0);
  let low = 0;
  let high = cumulativeWeights.length - 1;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((cumulativeWeights[middle] ?? 0) < target) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return words[low] ?? "";
}

function drawPhrase(source: ZipfWords, random: RandomSource, minWords: number, maxWords: number): string {
  const wordCount = minWords + Math.floor(random() * (maxWords - minWords + 1));
  return Array.from({ length: wordCount }, () => drawWord(source, random)).join(" ");
}

function findWord({ words }: ZipfWords, { fromRank, toRank, minLength, maxLength }: WordCriteria): string {
  const found = words
    .slice(fromRank, toRank)
    .find((word) => word.length >= minLength && word.length <= maxLength);
  if (found === undefined) {
    throw new Error(`No word between ranks ${String(fromRank)} and ${String(toRank)} with length ${String(minLength)} to ${String(maxLength)}`);
  }
  return found;
}

export function createVocabulary(seed: number): Vocabulary {
  const random = createRandomSource(seed);
  const taken = new Set<string>();
  const titleWords = buildZipfWords(TITLE_VOCABULARY_SIZE, random, taken);
  const authorWords = buildZipfWords(AUTHOR_VOCABULARY_SIZE, random, taken);
  return {
    drawTitle: () => drawPhrase(titleWords, random, MIN_TITLE_WORDS, MAX_TITLE_WORDS),
    drawAuthor: () => drawPhrase(authorWords, random, MIN_AUTHOR_WORDS, MAX_AUTHOR_WORDS),
    findTitleWord: (criteria) => findWord(titleWords, criteria),
    findAuthorWord: (criteria) => findWord(authorWords, criteria),
  };
}
