import { secondaryButton } from "#src/components/ui-classes";

interface LoadMoreButtonProps {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
}

export function LoadMoreButton({ hasMore, isLoading, onLoadMore }: LoadMoreButtonProps) {
  if (!hasMore) {
    return null;
  }
  return (
    <button type="button" className={secondaryButton} disabled={isLoading} onClick={onLoadMore}>
      Load more
    </button>
  );
}
