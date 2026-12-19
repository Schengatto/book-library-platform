import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { NotFoundPage } from "#src/app/NotFoundPage";
import { pageHeading, pill, textButton } from "#src/components/ui-classes";
import { BookActions } from "./BookActions";
import { fetchReference, referencesKeys, type ReferenceDetail } from "./references-api";

function readResultsPath(state: unknown): string {
  if (typeof state === "object" && state !== null && "resultsPath" in state && typeof state.resultsPath === "string") {
    return state.resultsPath;
  }
  return "/";
}

function describeBook(reference: ReferenceDetail): string {
  const parts = [reference.author, reference.year?.toString(), reference.publisher, `ISBN ${reference.isbn}`];
  return parts.filter((part) => part !== null && part !== undefined).join(" - ");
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
    <section className="space-y-4">
      <Link to={readResultsPath(location.state)} className={textButton}>
        Back to results
      </Link>
      <h1 className={pageHeading}>{reference.title}</h1>
      <p className="text-gray-600">{describeBook(reference)}</p>
      <p className={pill}>
        Availability: {reference.freeCopies} of {reference.copies} copies free
      </p>
      <BookActions reference={reference} />
    </section>
  );
}
