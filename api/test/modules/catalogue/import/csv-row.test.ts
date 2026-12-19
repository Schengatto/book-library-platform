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

  it("skips an ASIN id as INVALID_ISBN", () => {
    expect(mapCsvRow({ ...row, id: "B00009ANY9" })).toEqual({ kind: "skipped", reason: "INVALID_ISBN", rawIsbn: "B00009ANY9" });
  });

  it("reports INVALID_ISBN before an empty title and EMPTY_TITLE before an empty author", () => {
    expect(mapCsvRow({ ...row, id: "bad", title: "", author: "" })).toMatchObject({ reason: "INVALID_ISBN" });
    expect(mapCsvRow({ ...row, title: "", author: "" })).toMatchObject({ reason: "EMPTY_TITLE" });
  });

  it("keeps the raw year of a malformed year and loads the row with a null year", () => {
    expect(mapCsvRow({ ...row, publication_year: "19x4" })).toMatchObject({
      kind: "reference",
      invalidYearRaw: "19x4",
      reference: { year: null },
    });
  });

  it("reports no year anomaly for an unknown year", () => {
    expect(mapCsvRow({ ...row, publication_year: "0" })).toMatchObject({ invalidYearRaw: null, reference: { year: null } });
  });

  it("uppercases a lowercase check digit", () => {
    expect(mapCsvRow({ ...row, id: "002542730x" })).toMatchObject({ reference: { isbn: "002542730X" } });
  });

  it("skips a row whose title is empty after cleaning as EMPTY_TITLE", () => {
    expect(mapCsvRow({ ...row, title: " <b></b> " })).toEqual({ kind: "skipped", reason: "EMPTY_TITLE", rawIsbn: row.id });
  });

  it("skips a row whose author is empty after cleaning as EMPTY_AUTHOR", () => {
    expect(mapCsvRow({ ...row, author: "" })).toEqual({ kind: "skipped", reason: "EMPTY_AUTHOR", rawIsbn: row.id });
  });
});
