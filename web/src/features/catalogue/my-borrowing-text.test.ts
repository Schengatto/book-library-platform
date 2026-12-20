import { describe, expect, it } from "vitest";
import { myBorrowingText } from "./my-borrowing-text";
import type { MyBorrowing } from "./references-api";

const BASE: MyBorrowing = { id: "b1", status: "HELD", holdExpiresAt: "2026-01-05T22:30:00.000Z", dueDate: null };

describe("myBorrowingText", () => {
  it("shows the hold expiry day and Brussels time", () => {
    expect(myBorrowingText(BASE)).toBe("On hold for you until 5 Jan 23:30");
  });

  it("shows the due date of a loan", () => {
    expect(myBorrowingText({ ...BASE, status: "ON_LOAN", dueDate: "2026-02-17" })).toBe("On loan to you until 17 Feb 2026");
  });

  it("states an expired hold", () => {
    expect(myBorrowingText({ ...BASE, status: "EXPIRED" })).toBe("Your hold has expired");
  });

  it("says nothing for a closed borrowing", () => {
    expect(myBorrowingText({ ...BASE, status: "RETURNED" })).toBeNull();
  });
});
