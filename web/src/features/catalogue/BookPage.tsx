import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { NotFoundPage } from "#src/app/NotFoundPage";
import { BookActions } from "./BookActions";
import { fetchReference, referencesKeys, type ReferenceDetail } from "./references-api";

function readResultsSearch(state: unknown): string {
  if (typeof state === "object" && state !== null && "resultsSearch" in state && typeof state.resultsSearch === "string") {
    return state.resultsSearch;
  }
  return "";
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
        <button type="button" className="underline" onClick={() => void book.refetch()}>
          Retry
        </button>
      </div>
    );
  }

  const reference = book.data;
  return (
    <section className="space-y-4">
      <Link to={`/${readResultsSearch(location.state)}`} className="text-blue-700 underline">
        Back to results
      </Link>
      <h1 className="text-2xl font-bold">{reference.title}</h1>
      <p className="text-gray-600">{describeBook(reference)}</p>
      <p>
        Availability: {reference.freeCopies} of {reference.copies} copies free
      </p>
      <BookActions reference={reference} />
    </section>
  );
}
