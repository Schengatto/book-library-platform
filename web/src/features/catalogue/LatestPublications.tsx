import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { fetchLatestPublications, referencesKeys, type SearchItem } from "./references-api";
import { ResultRow, SearchMessage, resultList } from "./SearchResults";
import { sectionHeading } from "#src/components/ui-classes";

const LATEST_PUBLICATIONS_HEADING_ID = "latest-publications-heading";

export function LatestPublications() {
  const { pathname, search } = useLocation();
  const latest = useQuery<{ items: SearchItem[] }, ApiError>({
    queryKey: referencesKeys.latest,
    queryFn: ({ signal }) => fetchLatestPublications(signal),
  });

  if (latest.isError) {
    return (
      <p role="alert" className="text-sm text-red-700">
        The latest publications could not be loaded.
      </p>
    );
  }
  if (latest.isPending) {
    return <SearchMessage>Loading the latest publications</SearchMessage>;
  }
  if (latest.data.items.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={LATEST_PUBLICATIONS_HEADING_ID} className="space-y-3">
      <h2 id={LATEST_PUBLICATIONS_HEADING_ID} className={sectionHeading}>
        Latest publications
      </h2>
      <ul className={resultList}>
        {latest.data.items.map((item) => (
          <ResultRow key={item.id} item={item} resultsPath={`${pathname}${search}`} actions={null} />
        ))}
      </ul>
    </section>
  );
}
