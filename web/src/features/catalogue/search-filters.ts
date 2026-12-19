export interface SearchFilters {
  title: string;
  author: string;
  yearFrom: string;
  yearTo: string;
}

export const EMPTY_FILTERS: SearchFilters = { title: "", author: "", yearFrom: "", yearTo: "" };

const FILTER_NAMES = Object.keys(EMPTY_FILTERS) as (keyof SearchFilters)[];
const YEAR_PATTERN = /^\d{1,4}$/;

function readYear(raw: string | null): string {
  return raw !== null && YEAR_PATTERN.test(raw) ? raw : "";
}

export function readFilters(params: URLSearchParams): SearchFilters {
  return {
    title: params.get("title") ?? "",
    author: params.get("author") ?? "",
    yearFrom: readYear(params.get("yearFrom")),
    yearTo: readYear(params.get("yearTo")),
  };
}

export function normaliseFilters(filters: SearchFilters): SearchFilters {
  return {
    title: filters.title.trim(),
    author: filters.author.trim(),
    yearFrom: readYear(filters.yearFrom.trim()),
    yearTo: readYear(filters.yearTo.trim()),
  };
}

export function hasActiveFilters(filters: SearchFilters): boolean {
  return FILTER_NAMES.some((name) => normaliseFilters(filters)[name] !== "");
}

export function isYearRangeReversed(filters: SearchFilters): boolean {
  const { yearFrom, yearTo } = normaliseFilters(filters);
  return yearFrom !== "" && yearTo !== "" && Number(yearFrom) > Number(yearTo);
}

export function isSearchable(filters: SearchFilters): boolean {
  return hasActiveFilters(filters) && !isYearRangeReversed(filters);
}

export function writeFilters(filters: SearchFilters): URLSearchParams {
  const normalised = normaliseFilters(filters);
  const params = new URLSearchParams();
  for (const name of FILTER_NAMES) {
    if (normalised[name] !== "") {
      params.set(name, normalised[name]);
    }
  }
  return params;
}
