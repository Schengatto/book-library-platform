import { useId, type ChangeEvent } from "react";
import type { SearchFilters } from "./search-filters";
import { SearchIcon } from "./SearchIcon";

interface SearchFormProps {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}

const focusedCell = "focus-within:bg-raised";
const fieldCell = `col-span-full flex min-w-0 flex-col justify-center gap-0.5 border-t border-line px-4 py-2.5 md:col-span-1 md:border-t-0 md:border-l ${focusedCell}`;
const firstFieldCell = `col-span-1 flex min-w-0 flex-col justify-center gap-0.5 py-2.5 pr-4 pl-1 ${focusedCell}`;
const cellLabel = "text-xs text-muted";
const focusUnderline = "border-b-2 border-transparent outline-none focus:border-brand-600";
const bareInput = `w-full bg-transparent text-ink placeholder:text-gray-500 ${focusUnderline}`;
const yearInput = `w-[5ch] bg-transparent font-mono text-sm text-ink tabular-nums placeholder:font-sans placeholder:text-gray-500 ${focusUnderline}`;

export function SearchForm({ filters, onChange }: SearchFormProps) {
  const titleId = useId();
  const authorId = useId();
  const yearsLabelId = useId();

  function fieldProps(name: keyof SearchFilters) {
    return {
      type: "text",
      value: filters[name],
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        onChange({ ...filters, [name]: event.target.value });
      },
    };
  }

  return (
    <form
      role="search"
      className="grid grid-cols-[2.5rem_1fr] overflow-hidden rounded-xl border border-gray-400 bg-card shadow-xs focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600 md:grid-cols-[2.5rem_1.4fr_1.2fr_1fr]"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <span aria-hidden="true" className="grid place-items-center text-muted">
        <SearchIcon />
      </span>
      <div className={firstFieldCell}>
        <label htmlFor={titleId} className={cellLabel}>
          Title
        </label>
        <input id={titleId} {...fieldProps("title")} autoComplete="off" placeholder="Words from the title" className={bareInput} />
      </div>
      <div className={fieldCell}>
        <label htmlFor={authorId} className={cellLabel}>
          Author
        </label>
        <input id={authorId} {...fieldProps("author")} autoComplete="off" placeholder="Surname or name" className={bareInput} />
      </div>
      <div role="group" aria-labelledby={yearsLabelId} className={fieldCell}>
        <span id={yearsLabelId} className={cellLabel}>
          Published
        </span>
        <div className="flex items-center gap-2">
          <input {...fieldProps("yearFrom")} inputMode="numeric" maxLength={4} placeholder="from" aria-label="Year from" className={yearInput} />
          <span aria-hidden="true" className="text-muted">
            –
          </span>
          <input {...fieldProps("yearTo")} inputMode="numeric" maxLength={4} placeholder="to" aria-label="Year to" className={yearInput} />
        </div>
      </div>
    </form>
  );
}
