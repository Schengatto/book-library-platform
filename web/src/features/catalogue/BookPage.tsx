import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { NotFoundPage } from "#src/app/NotFoundPage";
import { pageHeading, textButton } from "#src/components/ui-classes";
import { BookActions } from "./BookActions";
import { BookCover } from "./BookCover";
import { BookFacts } from "./BookFacts";
import { fetchReference, referencesKeys, type ReferenceDetail } from "./references-api";

function readResultsPath(state: unknown): string {
  if (typeof state === "object" && state !== null && "resultsPath" in state && typeof state.resultsPath === "string") {
    return state.resultsPath;
  }
  return "/";
}

export function BookPage() {
  const { id = "" } = useParams();
  const location = useLocation();
  const book = useQuery<ReferenceDetail, ApiError>({
    queryKey: referencesKeys.detail(id),
    queryFn: ({ signal }) => fetchReference(id, signal),
  });

  if (book.isPending) {
    return <p className="text-gray-500">Loading</p>;
  }
  if (book.isError) {
    if (book.error.code === "NOT_FOUND") {
      return <NotFoundPage />;
    }
    return (
      <div role="alert" className="space-y-2 text-red-700">
        <p>{book.error.message}</p>
        <button type="button" className="font-semibold underline" onClick={() => void book.refetch()}>
          Retry
        </button>
      </div>
    );
  }

  const reference = book.data;
  return (
    <section>
      <Link to={readResultsPath(location.state)} className={`mb-6 inline-block ${textButton}`}>
        Back to results
      </Link>
      <div className="grid items-start gap-10 pt-6 md:grid-cols-[15rem_1fr] md:gap-14">
        <BookCover isbn={reference.isbn} title={reference.title} author={reference.author} />
        <div>
          <h1 className={pageHeading}>{reference.title}</h1>
          <p className="mt-1 text-lg text-ink-2">{reference.author}</p>
          <BookFacts reference={reference} />
          <BookActions reference={reference} />
        </div>
      </div>
    </section>
  );
}
