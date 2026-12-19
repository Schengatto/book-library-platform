import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS, hasActiveFilters, isSearchable, isYearRangeReversed, readFilters, writeFilters } from "./search-filters";

describe("search filters", () => {
  it("round-trips through the URL", () => {
    const filters = { title: "harry pot", author: "rowl", yearFrom: "1990", yearTo: "2005" };

    const params = writeFilters(filters);

    expect(readFilters(new URLSearchParams(params.toString()))).toEqual(filters);
  });

  it("reads an empty URL as no filters", () => {
    expect(readFilters(new URLSearchParams(""))).toEqual(EMPTY_FILTERS);
  });

  it("drops a year that is not one to four digits", () => {
    const filters = readFilters(new URLSearchParams("yearFrom=abc&yearTo=19999"));

    expect(filters.yearFrom).toBe("");
    expect(filters.yearTo).toBe("");
  });

  it("writes trimmed values and leaves out the empty ones", () => {
    const params = writeFilters({ ...EMPTY_FILTERS, title: "  potter ", yearFrom: " 1999" });

    expect(params.toString()).toBe("title=potter&yearFrom=1999");
  });

  it("tells whether any filter is set", () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, title: "   " })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, yearTo: "2001" })).toBe(true);
  });

  it("flags a first year after the last year and does not search it", () => {
    const reversed = { ...EMPTY_FILTERS, yearFrom: "2005", yearTo: "1990" };

    expect(isYearRangeReversed(reversed)).toBe(true);
    expect(isSearchable(reversed)).toBe(false);
    expect(isYearRangeReversed({ ...EMPTY_FILTERS, yearFrom: "1990", yearTo: "1990" })).toBe(false);
    expect(isYearRangeReversed({ ...EMPTY_FILTERS, yearFrom: "2005" })).toBe(false);
    expect(isSearchable({ ...EMPTY_FILTERS, title: "potter" })).toBe(true);
  });
});
