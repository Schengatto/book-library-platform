import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "#src/test/render-app";
import { callsTo } from "#src/test/api-calls";
import { borrowing, emptyBorrowings, stubLoans } from "./loans-test-helpers";

const BORROWINGS_REFRESH_INTERVAL_MS = 60_000;

describe("My loans refresh", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("refetches every minute so the posted late days and fees stay current", async () => {
    let posted = { lateDaysPosted: 1, lateFeesCents: 20 };
    const fetchMock = stubLoans(() =>
      Response.json(emptyBorrowings({ loans: [borrowing({ status: "ON_LOAN", dueDate: "2026-02-17", ...posted })] })),
    );
    renderApp("/me/loans");
    expect(await screen.findByText("1 day late")).toBeInTheDocument();

    posted = { lateDaysPosted: 2, lateFeesCents: 40 };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(BORROWINGS_REFRESH_INTERVAL_MS);
    });

    await waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/me/borrowings")).toHaveLength(2);
    });
    expect(await screen.findByText("2 days late")).toBeInTheDocument();
    expect(screen.getByText("late fees €0.40")).toBeInTheDocument();
  });
});
