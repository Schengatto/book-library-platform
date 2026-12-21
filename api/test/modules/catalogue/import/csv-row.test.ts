import { mapCsvRow, type CsvRow } from "#src/modules/catalogue/import/csv-row";

const CURRENT_YEAR = 2026;
const row: CsvRow = { id: "0195153448", title: "Dune", author: "F. Herbert", publication_year: "1965", publisher: "Ace" };

function mapRow(candidate: CsvRow) {
  return mapCsvRow(candidate, CURRENT_YEAR);
}

describe("mapCsvRow", () => {
  it("decodes entities, strips tags and applies the catalogue defaults", () => {
    expect(
      mapRow({ ...row, id: "0195153448", title: "<i>Dune</i> &amp; More", publication_year: "0", publisher: "" }),
    ).toMatchObject({
      kind: "reference",
      reference: { title: "Dune & More", year: null, publisher: null, copies: 4, retailPriceCents: 2000, committed: 0, waitingCount: 0 },
    });
  });

  it("keeps the year and publisher when present", () => {
    expect(mapRow(row)).toMatchObject({ reference: { year: 1965, publisher: "Ace", isbn: "0195153448" } });
  });

  it("derives the search fields", () => {
    expect(mapRow(row)).toMatchObject({ reference: { titleNorm: "dune", authorNorm: "f herbert" } });
  });

  it("skips an ASIN id as INVALID_ISBN", () => {
    expect(mapRow({ ...row, id: "B00009ANY9" })).toEqual({ kind: "skipped", reason: "INVALID_ISBN", rawIsbn: "B00009ANY9" });
  });

  it("reports INVALID_ISBN before an empty title and EMPTY_TITLE before an empty author", () => {
    expect(mapRow({ ...row, id: "bad", title: "", author: "" })).toMatchObject({ reason: "INVALID_ISBN" });
    expect(mapRow({ ...row, title: "", author: "" })).toMatchObject({ reason: "EMPTY_TITLE" });
  });

  it("keeps the raw year of a malformed year and loads the row with a null year", () => {
    expect(mapRow({ ...row, publication_year: "19x4" })).toMatchObject({
      kind: "reference",
      invalidYearRaw: "19x4",
      reference: { year: null },
    });
  });

  it("keeps the raw year of a year out of range and loads the row with a null year", () => {
    expect(mapRow({ ...row, publication_year: "99999" })).toMatchObject({
      kind: "reference",
      invalidYearRaw: "99999",
      reference: { year: null },
    });
  });

  it("reports no year anomaly for an unknown year", () => {
    expect(mapRow({ ...row, publication_year: "0" })).toMatchObject({ invalidYearRaw: null, reference: { year: null } });
  });

  it("uppercases a lowercase check digit", () => {
    expect(mapRow({ ...row, id: "002542730x" })).toMatchObject({ reference: { isbn: "002542730X" } });
  });

  it("skips a row whose title is empty after cleaning as EMPTY_TITLE", () => {
    expect(mapRow({ ...row, title: " <b></b> " })).toEqual({ kind: "skipped", reason: "EMPTY_TITLE", rawIsbn: row.id });
  });

  it("skips a row whose author is empty after cleaning as EMPTY_AUTHOR", () => {
    expect(mapRow({ ...row, author: "" })).toEqual({ kind: "skipped", reason: "EMPTY_AUTHOR", rawIsbn: row.id });
  });
});
