import { describe, expect, it } from "vitest";
import { flattenPages } from "./imports-api";

describe("flattenPages", () => {
  it("joins the items of the pages in order", () => {
    const pages = [
      { items: [{ id: "a" }, { id: "b" }], nextCursor: "c1" },
      { items: [{ id: "c" }], nextCursor: null },
    ];

    expect(flattenPages(pages)).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
  });

  it("keeps the first copy of an item that moved across the pages", () => {
    const pages = [
      { items: [{ id: "a", version: 1 }], nextCursor: "c1" },
      { items: [{ id: "a", version: 2 }, { id: "b", version: 1 }], nextCursor: null },
    ];

    expect(flattenPages(pages)).toEqual([
      { id: "a", version: 1 },
      { id: "b", version: 1 },
    ]);
  });

  it("answers an empty list without pages", () => {
    expect(flattenPages([])).toEqual([]);
  });
});
