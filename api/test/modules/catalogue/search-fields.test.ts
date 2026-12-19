import { deriveSearchFields } from "#src/modules/catalogue/search-fields";

describe("deriveSearchFields", () => {
  const fields = deriveSearchFields({ isbn: "0439139600", title: "The Harry Potter", author: "J. K. Rowling" });

  it("keeps every word, stop-words included, in the normalised title", () => {
    expect(fields.titleNorm).toBe("the harry potter");
    expect(fields.authorNorm).toBe("j k rowling");
  });

  it("builds the prefix keys without stop-words", () => {
    expect(fields.titlePrefixes).toContain("harry");
    expect(fields.titlePrefixes).not.toContain("th");
    expect(fields.authorPrefixes).toEqual(["ro", "row", "rowl", "rowli", "rowlin", "rowling"]);
  });

  it("builds the sort key from the normalised title and the isbn", () => {
    expect(fields.sortKey).toBe("the harry potter\u00000439139600");
  });
});
