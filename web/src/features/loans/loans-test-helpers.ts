import type { BorrowingView, MemberBorrowings } from "#src/features/circulation/circulation-api";
import { MEMBER, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";

export function borrowing(overrides: Partial<BorrowingView>): BorrowingView {
  return {
    id: "b1",
    referenceId: "r1",
    isbn: "0439139600",
    title: "Goblet of Fire",
    author: "J. K. Rowling",
    status: "HELD",
    source: "ONLINE",
    heldAt: "2026-01-01T10:00:00.000Z",
    holdExpiresAt: "2026-01-05T22:30:00.000Z",
    pickedUpAt: null,
    dueDate: null,
    closedAt: null,
    lateDaysPosted: 0,
    lateFeesCents: 0,
    ...overrides,
  };
}

export function emptyBorrowings(overrides: Partial<MemberBorrowings> = {}): MemberBorrowings {
  return { holds: [], loans: [], waitlist: [], pastWaitlist: [], history: { items: [], nextCursor: null }, ...overrides };
}

export function stubLoans(borrowings: StubbedHandler, extra: Record<string, StubbedHandler> = {}) {
  return stubApi({
    ...sessionOf({ ...MEMBER, commitments: 2 }),
    "GET /me/borrowings": borrowings,
    ...extra,
  });
}

export function callsTo(fetchMock: ReturnType<typeof stubApi>, method: string, path: string) {
  return fetchMock.mock.calls.filter(([input, init]) => {
    return (init?.method ?? "GET") === method && new URL(input, "http://localhost").pathname === `/api/v1${path}`;
  });
}
