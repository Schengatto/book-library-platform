import { useSearchParams } from "react-router";
import { pageHeading } from "#src/components/ui-classes";
import { LatestPublications } from "./LatestPublications";
import { ReferenceSearch } from "./ReferenceSearch";
import { isSearchable, readFilters } from "./search-filters";

export function CataloguePage() {
  const [searchParams] = useSearchParams();
  const isSearching = isSearchable(readFilters(searchParams));
  return (
    <section className="space-y-6">
      <h1 className={pageHeading}>Catalogue</h1>
      <ReferenceSearch />
      {!isSearching && <LatestPublications />}
    </section>
  );
}
