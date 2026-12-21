import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeskBorrowing } from "#src/features/circulation/circulation-api";
import { borrowing } from "#src/features/loans/loans-test-helpers";
import { callsTo } from "#src/test/api-calls";
import { LIBRARIAN, renderApp, sessionOf, stubApi } from "#src/test/render-app";

const DESK_REFRESH_INTERVAL_MS = 60_000;

function hold(status: DeskBorrowing["status"]): DeskBorrowing {
  return { ...borrowing({ title: "Clara Callan", status }), memberEmail: "anna@example.com", lateDays: 0 };
}

describe("Desk refresh", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("refetches every minute so a hold that expired loses its confirm button", async () => {
    let expired = false;
    const fetchMock = stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /desk/borrowings": () => Response.json({ holds: [hold(expired ? "EXPIRED" : "HELD")], loans: [] }),
    });
    renderApp("/desk");

    fireEvent.change(await screen.findByLabelText("Member email"), { target: { value: "anna@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("button", { name: "Confirm pickup of Clara Callan" })).toBeInTheDocument();

    expired = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DESK_REFRESH_INTERVAL_MS);
    });

    await waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/desk/borrowings")).toHaveLength(2);
    });
    expect(await screen.findByText(/this hold cannot be confirmed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Confirm pickup/ })).not.toBeInTheDocument();
  });
});
