import { input } from "#src/components/ui-classes";
import type { SearchFilters } from "./search-filters";

interface SearchFormProps {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}

const FIELDS: { name: keyof SearchFilters; label: string; numeric: boolean }[] = [
  { name: "title", label: "Title", numeric: false },
  { name: "author", label: "Author", numeric: false },
  { name: "yearFrom", label: "Year from", numeric: true },
  { name: "yearTo", label: "Year to", numeric: true },
];

export function SearchForm({ filters, onChange }: SearchFormProps) {
  return (
    <form
      role="search"
      className="grid grid-cols-2 gap-4 sm:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      {FIELDS.map(({ name, label, numeric }) => (
        <label key={name} className="block space-y-1">
          <span className="font-semibold text-ink">{label}</span>
          <input
            type="text"
            value={filters[name]}
            inputMode={numeric ? "numeric" : "text"}
            maxLength={numeric ? 4 : undefined}
            onChange={(event) => {
              onChange({ ...filters, [name]: event.target.value });
            }}
            className={input}
          />
        </label>
      ))}
    </form>
  );
}
