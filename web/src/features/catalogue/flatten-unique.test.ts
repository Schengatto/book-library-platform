import { describe, expect, it } from "vitest";
import { flattenUniqueById } from "./flatten-unique";
import type { SearchItem, SearchPage } from "./references-api";

function item(id: string): SearchItem {
  return { id, isbn: `isbn-${id}`, title: `Title ${id}`, author: "Author", year: 2000, copies: 4, freeCopies: 2 };
}

describe("flattenUniqueById", () => {
  it("keeps the order of the pages", () => {
    const pages: SearchPage[] = [
      { items: [item("a"), item("b")], nextCursor: "c1" },
      { items: [item("c")], nextCursor: null },
    ];

    expect(flattenUniqueById(pages).map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("keeps the first occurrence of an id repeated across pages", () => {
    const pages: SearchPage[] = [
      { items: [item("a"), item("b")], nextCursor: "c1" },
      { items: [item("b"), item("c")], nextCursor: null },
    ];

    expect(flattenUniqueById(pages).map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("returns nothing for no pages", () => {
    expect(flattenUniqueById([])).toEqual([]);
  });
});
