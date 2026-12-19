import { mapCsvRow, type CsvRow } from "#src/modules/catalogue/import/csv-row";

const row: CsvRow = { id: "0195153448", title: "Dune", author: "F. Herbert", publication_year: "1965", publisher: "Ace" };

describe("mapCsvRow", () => {
  it("decodes entities, strips tags and applies the catalogue defaults", () => {
    expect(
      mapCsvRow({ ...row, id: "0195153448", title: "<i>Dune</i> &amp; More", publication_year: "0", publisher: "" }),
    ).toMatchObject({
      kind: "reference",
      reference: { title: "Dune & More", year: null, publisher: null, copies: 4, retailPriceCents: 2000, committed: 0, waitingCount: 0 },
    });
  });

  it("keeps the year and publisher when present", () => {
    expect(mapCsvRow(row)).toMatchObject({ reference: { year: 1965, publisher: "Ace", isbn: "0195153448" } });
  });

  it("derives the search fields", () => {
    expect(mapCsvRow(row)).toMatchObject({ reference: { titleNorm: "dune", authorNorm: "f herbert" } });
  });

  it("skips an ASIN id", () => {
    expect(mapCsvRow({ ...row, id: "B00009ANY9" })).toEqual({ kind: "skipped", rawIsbn: "B00009ANY9" });
  });

  it("uppercases a lowercase check digit", () => {
    expect(mapCsvRow({ ...row, id: "002542730x" })).toMatchObject({ reference: { isbn: "002542730X" } });
  });

  it("skips a row whose title is empty after cleaning", () => {
    expect(mapCsvRow({ ...row, title: " <b></b> " })).toEqual({ kind: "skipped", rawIsbn: row.id });
  });

  it("skips a row whose author is empty after cleaning", () => {
    expect(mapCsvRow({ ...row, author: "" })).toEqual({ kind: "skipped", rawIsbn: row.id });
  });
});
