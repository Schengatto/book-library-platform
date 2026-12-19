import { buildSortKey, indexWords, normaliseText, prefixKeys } from "#src/modules/catalogue/normalise";

describe("normaliseText", () => {
  it("removes accents, lowercases and turns punctuation into single spaces", () => {
    expect(normaliseText("Él Niño's  Café!")).toBe("el nino s cafe");
  });
});

describe("indexWords", () => {
  it("drops stop-words", () => {
    expect(indexWords("The Lord of the Rings")).toEqual(["lord", "rings"]);
  });

  it("drops words shorter than 2 characters", () => {
    expect(indexWords("a b")).toEqual([]);
  });
});

describe("prefixKeys", () => {
  it("builds prefixes from 2 characters for every word", () => {
    expect(prefixKeys(indexWords("The Harry Potter"))).toEqual([
      "ha", "har", "harr", "harry", "po", "pot", "pott", "potte", "potter",
    ]);
  });

  it("stops at 10 characters", () => {
    expect(prefixKeys(["encyclopedia"]).at(-1)).toBe("encycloped");
  });

  it("does not repeat a prefix", () => {
    expect(prefixKeys(["harry", "harry"])).toHaveLength(4);
  });
});

describe("buildSortKey", () => {
  it("joins the first 40 characters of the title and the isbn with a null character", () => {
    expect(buildSortKey("x".repeat(50), "0439139600")).toBe(`${"x".repeat(40)}\u00000439139600`);
  });
});
