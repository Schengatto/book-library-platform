import { createVocabulary } from "../../scripts/load/vocabulary";

function wordFrequencies(titles: string[]): Map<string, number> {
  const frequencies = new Map<string, number>();
  for (const word of titles.flatMap((title) => title.split(" "))) {
    frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
  }
  return frequencies;
}

describe("createVocabulary", () => {
  it("draws the same titles and authors for the same seed", () => {
    const first = createVocabulary(11);
    const second = createVocabulary(11);

    expect([first.drawTitle(), first.drawAuthor(), first.drawTitle()]).toEqual([
      second.drawTitle(),
      second.drawAuthor(),
      second.drawTitle(),
    ]);
  });

  it("draws different words for a different seed", () => {
    expect(createVocabulary(1).drawTitle()).not.toBe(createVocabulary(2).drawTitle());
  });

  it("gives a few words most of the draws and leaves many words rare", () => {
    const vocabulary = createVocabulary(5);
    const frequencies = wordFrequencies(Array.from({ length: 5000 }, () => vocabulary.drawTitle()));
    const counts = [...frequencies.values()].sort((left, right) => right - left);

    expect(counts[0]).toBeGreaterThan(500);
    expect(counts.filter((count) => count <= 2).length).toBeGreaterThan(counts.length / 2);
  });

  it("finds a word by rank and length, and throws when none fits", () => {
    const vocabulary = createVocabulary(5);

    const word = vocabulary.findTitleWord({ fromRank: 0, toRank: 100, minLength: 6, maxLength: 8 });

    expect(word.length).toBeGreaterThanOrEqual(6);
    expect(word.length).toBeLessThanOrEqual(8);
    expect(() => vocabulary.findAuthorWord({ fromRank: 0, toRank: 5, minLength: 40, maxLength: 41 })).toThrow("No word");
  });
});
