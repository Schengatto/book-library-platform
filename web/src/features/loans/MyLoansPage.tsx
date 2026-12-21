import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useMe } from "#src/api/auth";
import { formErrorMessage } from "#src/components/form-error-message";
import { CommitmentSlots } from "#src/components/CommitmentSlots";
import { EmptyState } from "#src/components/EmptyState";
import { pageHeading, secondaryButton, sectionHeading, shelfList } from "#src/components/ui-classes";
import { MAX_COMMITMENTS } from "#src/features/circulation/commitment-limit";
import { useMyBorrowings, type BorrowingView } from "#src/features/circulation/circulation-api";
import { WaitlistSection } from "#src/features/waitlist/WaitlistSection";
import { HistoryList } from "./HistoryList";
import { HoldRow } from "./HoldRow";
import { historyItemsOf } from "./history-items";
import { LoanRow } from "./LoanRow";

interface SectionProps {
  title: string;
  items: BorrowingView[];
  render: (item: BorrowingView) => ReactNode;
}

function Section({ title, items, render }: SectionProps) {
  if (items.length === 0) {
    return null;
  }
  const headingId = `${title.toLowerCase()}-heading`;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className={sectionHeading}>
        {title}
      </h2>
      <ul className={shelfList}>{items.map(render)}</ul>
    </section>
  );
}

export function MyLoansPage() {
  const me = useMe();
  const borrowings = useMyBorrowings();
  const [cancelError, setCancelError] = useState("");

  if (borrowings.isError && !borrowings.data) {
    return (
      <div role="alert" className="space-y-2 text-red-700">
        <p>{borrowings.error.message}</p>
        <button type="button" className="font-semibold underline" onClick={() => void borrowings.refetch()}>
          Retry
        </button>
      </div>
    );
  }
  const firstPage = borrowings.data?.pages[0];
  if (!firstPage) {
    return <p className="text-gray-500">Loading</p>;
  }

  const { holds, loans, waitlist, pastWaitlist } = firstPage;
  const historyItems = historyItemsOf(borrowings.data?.pages ?? []);
  const isEmpty =
    holds.length === 0 &&
    loans.length === 0 &&
    waitlist.length === 0 &&
    pastWaitlist.length === 0 &&
    historyItems.length === 0;
  const refreshFailed = borrowings.isError && !borrowings.isFetchNextPageError;

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className={pageHeading}>My loans</h1>
        {me.data ? (
          <div className="flex items-center gap-2 text-[13px] text-ink-2">
            <CommitmentSlots used={me.data.commitments} total={MAX_COMMITMENTS} />
            <p className="tabular-nums">
              {me.data.commitments} of {MAX_COMMITMENTS} used
            </p>
          </div>
        ) : null}
      </div>
      {refreshFailed ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(borrowings.error)}
        </p>
      ) : null}
      {isEmpty ? (
        <EmptyState
          title="No holds or loans yet"
          action={
            <Link to="/" className={secondaryButton}>
              Browse the catalogue
            </Link>
          }
        >
          Hold a book from the catalogue and pick it up at the desk
        </EmptyState>
      ) : null}
      {cancelError === "" ? null : (
        <p role="alert" className="text-sm text-red-700">
          {cancelError}
        </p>
      )}
      <Section
        title="Holds"
        items={holds}
        render={(hold) => (
          <HoldRow
            key={hold.id}
            hold={hold}
            onCancelError={setCancelError}
            onCancelled={() => {
              setCancelError("");
            }}
          />
        )}
      />
      <Section title="Loans" items={loans} render={(loan) => <LoanRow key={loan.id} loan={loan} />} />
      <WaitlistSection entries={waitlist} />
      <HistoryList
        items={historyItems}
        pastWaitlist={pastWaitlist}
        hasMore={borrowings.hasNextPage}
        isLoadingMore={borrowings.isFetchingNextPage}
        loadMoreError={borrowings.isFetchNextPageError ? formErrorMessage(borrowings.error) : ""}
        onLoadMore={() => void borrowings.fetchNextPage()}
      />
    </section>
  );
}
