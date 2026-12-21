import { formatBrusselsDate } from "#src/components/format-date";
import { formatEuros } from "#src/components/format-euros";
import { secondaryButton, sectionHeading } from "#src/components/ui-classes";
import { BORROWING_STATUS_LABELS, type BorrowingView } from "#src/features/circulation/circulation-api";
import { PastWaitlistRow } from "#src/features/waitlist/PastWaitlistRow";
import type { ClosedWaitlistEntry } from "#src/features/waitlist/waitlist-types";

interface HistoryListProps {
  items: BorrowingView[];
  pastWaitlist: ClosedWaitlistEntry[];
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMoreError: string;
  onLoadMore: () => void;
}

function statusText(item: BorrowingView): string {
  const label = BORROWING_STATUS_LABELS[item.status].toLowerCase();
  return item.closedAt === null ? label : `${label} ${formatBrusselsDate(item.closedAt)}`;
}

function HistoryRow({ item }: { item: BorrowingView }) {
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="font-semibold">{item.title}</span>
      <span className="text-gray-600">{item.author}</span>
      <span className="text-gray-600">{statusText(item)}</span>
      {item.lateFeesCents > 0 ? (
        <span className="ml-auto text-gray-600">late fees {formatEuros(item.lateFeesCents)}</span>
      ) : null}
    </li>
  );
}

export function HistoryList({ items, pastWaitlist, hasMore, isLoadingMore, loadMoreError, onLoadMore }: HistoryListProps) {
  if (items.length === 0 && pastWaitlist.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="history-heading" className="space-y-2">
      <h2 id="history-heading" className={sectionHeading}>
        History
      </h2>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <HistoryRow key={item.id} item={item} />
        ))}
      </ul>
      {hasMore ? (
        <button type="button" className={secondaryButton} disabled={isLoadingMore} onClick={onLoadMore}>
          Load more
        </button>
      ) : null}
      {loadMoreError === "" ? null : (
        <p role="alert" className="text-sm text-red-700">
          {loadMoreError}
        </p>
      )}
      {pastWaitlist.length === 0 ? null : (
        <div className="space-y-2">
          <h3 className="text-base font-medium">Past waitlist</h3>
          <ul className="divide-y divide-line">
            {pastWaitlist.map((entry) => (
              <PastWaitlistRow key={`${entry.referenceId}-${entry.joinedAt}`} entry={entry} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
