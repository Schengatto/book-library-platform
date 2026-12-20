import { describe, expect, it } from "vitest";
import type { BorrowingView, MemberBorrowings } from "#src/features/circulation/circulation-api";
import { historyItemsOf } from "./history-items";

function pageOf(ids: string[]): MemberBorrowings {
  const items = ids.map((id) => ({ id }) as BorrowingView);
  return { holds: [], loans: [], waitlist: [], pastWaitlist: [], history: { items, nextCursor: null } };
}

describe("historyItemsOf", () => {
  it("flattens the pages in order", () => {
    expect(historyItemsOf([pageOf(["a", "b"]), pageOf(["c"])]).map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("keeps the first occurrence of a row repeated across pages", () => {
    expect(historyItemsOf([pageOf(["a", "b"]), pageOf(["b", "c"])]).map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("returns nothing for no pages", () => {
    expect(historyItemsOf([])).toEqual([]);
  });
});
