import { buildSearchQuery } from "#src/modules/catalogue/search/build-search-query";

const refineSearch = expect.objectContaining({ code: "REFINE_SEARCH", status: 422 });
const invalidCursor = expect.objectContaining({ code: "VALIDATION_ERROR" });

describe("buildSearchQuery", () => {
  it("drives the title index with the longest word and filters on the other words", () => {
    expect(buildSearchQuery({ title: "harr pot", author: "rowl" }, null)).toEqual({
      filter: { $and: [{ titlePrefixes: "harr" }, { titlePrefixes: "pot" }, { authorPrefixes: "rowl" }] },
      hint: { titlePrefixes: 1, sortKey: 1 },
      sort: { sortKey: 1 },
      limit: 21,
    });
  });

  it("puts the longest word first whatever the typing order", () => {
    expect(buildSearchQuery({ title: "pot harr" }, null).filter).toEqual({
      $and: [{ titlePrefixes: "harr" }, { titlePrefixes: "pot" }],
    });
  });

  it("drives the author index when only the author is typed", () => {
    expect(buildSearchQuery({ author: "tolkien" }, null).hint).toEqual({ authorPrefixes: 1, sortKey: 1 });
  });

  it("orders a year only search by year then sort key", () => {
    expect(buildSearchQuery({ yearFrom: 1990, yearTo: 2000 }, null)).toMatchObject({
      filter: { year: { $gte: 1990, $lte: 2000 } },
      hint: { year: 1, sortKey: 1 },
      sort: { year: 1, sortKey: 1 },
    });
  });

  it("accepts a single year bound", () => {
    expect(buildSearchQuery({ yearTo: 2000 }, null).filter).toEqual({ year: { $lte: 2000 } });
  });

  it("adds the year bounds to a word search", () => {
    expect(buildSearchQuery({ title: "pot", yearFrom: 1990 }, null)).toMatchObject({
      filter: { $and: [{ titlePrefixes: "pot" }], year: { $gte: 1990 } },
      hint: { titlePrefixes: 1, sortKey: 1 },
    });
  });

  it("removes the stop-words, also the last word", () => {
    expect(buildSearchQuery({ title: "lord of the" }, null).filter).toEqual({ $and: [{ titlePrefixes: "lord" }] });
  });

  it.each([["the of"], ["!! a"], [""]])("answers REFINE_SEARCH when %j leaves no word and no year", (title) => {
    expect(() => buildSearchQuery({ title }, null)).toThrow(refineSearch);
  });

  it("falls back to the year order when the words are all removed but a year is given", () => {
    expect(buildSearchQuery({ title: "the", yearFrom: 1990 }, null).hint).toEqual({ year: 1, sortKey: 1 });
  });

  it("keys a long word on its first 10 characters and anchors the full word on the normalised text", () => {
    expect(buildSearchQuery({ title: "encyclopedias" }, null).filter).toEqual({
      $and: [{ titlePrefixes: "encycloped" }, { titleNorm: { $regex: "(^| )encyclopedias" } }],
    });
    expect(buildSearchQuery({ author: "encyclopedias" }, null).filter).toEqual({
      $and: [{ authorPrefixes: "encycloped" }, { authorNorm: { $regex: "(^| )encyclopedias" } }],
    });
  });

  it("does not repeat a word typed twice", () => {
    expect(buildSearchQuery({ title: "pot pot" }, null).filter).toEqual({ $and: [{ titlePrefixes: "pot" }] });
  });

  it("continues after the sort key of the cursor", () => {
    expect(buildSearchQuery({ title: "pot" }, { k: "abc" }).filter).toMatchObject({ sortKey: { $gt: "abc" } });
  });

  it("continues a year order after the year then the sort key", () => {
    expect(buildSearchQuery({ yearFrom: 1990 }, { y: 1999, k: "x" }).filter).toMatchObject({
      $or: [{ year: { $gt: 1999 } }, { year: 1999, sortKey: { $gt: "x" } }],
    });
  });

  it("rejects a cursor of the other order", () => {
    expect(() => buildSearchQuery({ title: "pot" }, { y: 1999, k: "x" })).toThrow(invalidCursor);
    expect(() => buildSearchQuery({ yearFrom: 1990 }, { k: "x" })).toThrow(invalidCursor);
  });
});
