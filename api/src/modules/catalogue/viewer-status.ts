import type { CurrentUser } from "#src/shared/http/current-user";

export interface MyBorrowingView {
  id: string;
  status: string;
  holdExpiresAt: string;
  dueDate: string | null;
}

export interface ViewerStatus {
  myBorrowing: MyBorrowingView | null;
}

export interface ViewerStatusLookup {
  findViewerStatus(viewer: CurrentUser, referenceId: string): Promise<ViewerStatus>;
}
