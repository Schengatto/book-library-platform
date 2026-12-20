import { describe, expect, it } from "vitest";
import type { CurrentUser } from "#src/api/auth";
import { holdButtonState } from "./hold-button-state";
import type { ReferenceDetail } from "./references-api";

const AVAILABLE_BOOK: ReferenceDetail = {
  id: "2",
  isbn: "0439139600",
  title: "Harry Potter and the Goblet of Fire",
  author: "J. K. Rowling",
  year: 2000,
  publisher: "Scholastic",
  retailPriceCents: 2000,
  copies: 4,
  committed: 2,
  freeCopies: 2,
  myBorrowing: null,
  myWaitlist: null,
};

const ELIGIBLE_MEMBER: CurrentUser = {
  id: "member-1",
  email: "member@example.com",
  role: "MEMBER",
  balanceCents: 1000,
  commitments: 0,
};

describe("holdButtonState", () => {
  it("enables the button for an eligible member when a copy is free", () => {
    expect(holdButtonState(AVAILABLE_BOOK, ELIGIBLE_MEMBER)).toEqual({ kind: "enabled" });
  });

  it("enables the button at exactly the hold fee", () => {
    expect(holdButtonState(AVAILABLE_BOOK, { ...ELIGIBLE_MEMBER, balanceCents: 300 })).toEqual({ kind: "enabled" });
  });

  it("hides the button when no copy is free", () => {
    expect(holdButtonState({ ...AVAILABLE_BOOK, freeCopies: 0 }, ELIGIBLE_MEMBER)).toEqual({ kind: "hidden" });
  });

  it.each([
    ["3 commitments", { commitments: 3 }, "You already have 3 holds and loans"],
    ["a negative balance", { balanceCents: -100 }, "Your balance is negative, top up first"],
    ["a balance below the hold fee", { balanceCents: 250 }, "Not enough balance, top up first"],
  ])("disables the button with %s", (_label, change, reason) => {
    expect(holdButtonState(AVAILABLE_BOOK, { ...ELIGIBLE_MEMBER, ...change })).toEqual({ kind: "disabled", reason });
  });

  it("disables the button when the member already has the book", () => {
    const heldBook: ReferenceDetail = {
      ...AVAILABLE_BOOK,
      myBorrowing: { id: "b1", status: "HELD", holdExpiresAt: "2026-01-05T23:00:00.000Z", dueDate: null },
    };

    expect(holdButtonState(heldBook, ELIGIBLE_MEMBER)).toEqual({
      kind: "disabled",
      reason: "You already have this book",
    });
  });

  it("reports the commitments limit before the balance and the balance before the own book", () => {
    const heldBook: ReferenceDetail = {
      ...AVAILABLE_BOOK,
      myBorrowing: { id: "b1", status: "HELD", holdExpiresAt: "2026-01-05T23:00:00.000Z", dueDate: null },
    };

    expect(holdButtonState(heldBook, { ...ELIGIBLE_MEMBER, commitments: 3, balanceCents: -5 })).toEqual({
      kind: "disabled",
      reason: "You already have 3 holds and loans",
    });
    expect(holdButtonState(heldBook, { ...ELIGIBLE_MEMBER, balanceCents: 100 })).toEqual({
      kind: "disabled",
      reason: "Not enough balance, top up first",
    });
  });
});
