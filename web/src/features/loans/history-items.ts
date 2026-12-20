import type { BorrowingView, MemberBorrowings } from "#src/features/circulation/circulation-api";

export function historyItemsOf(pages: MemberBorrowings[]): BorrowingView[] {
  const itemsById = new Map<string, BorrowingView>();
  for (const item of pages.flatMap((page) => page.history.items)) {
    if (!itemsById.has(item.id)) {
      itemsById.set(item.id, item);
    }
  }
  return [...itemsById.values()];
}
