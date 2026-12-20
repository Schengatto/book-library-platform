import { formatBrusselsDateTime, formatPlainDate } from "#src/components/format-date";
import type { MyBorrowing } from "./references-api";

export function myBorrowingText(borrowing: MyBorrowing): string | null {
  switch (borrowing.status) {
    case "HELD":
      return `On hold for you until ${formatBrusselsDateTime(borrowing.holdExpiresAt)}`;
    case "ON_LOAN":
      return borrowing.dueDate === null ? "On loan to you" : `On loan to you until ${formatPlainDate(borrowing.dueDate)}`;
    case "EXPIRED":
      return "Your hold has expired";
    case "RETURNED":
    case "PURCHASED":
    case "CANCELLED":
      return null;
  }
}
