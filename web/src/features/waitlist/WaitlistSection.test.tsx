import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyBorrowings, stubLoans } from "#src/features/loans/loans-test-helpers";
import { callsTo } from "#src/test/api-calls";
import { renderApp } from "#src/test/render-app";
import type { ClosedWaitlistEntry, WaitlistEntry } from "./waitlist-types";

const WAITING_ENTRY: WaitlistEntry = {
  referenceId: "r7",
  isbn: "0345339681",
  title: "The Kitchen God's Wife",
  author: "Amy Tan",
  status: "WAITING",
  position: 2,
  joinedAt: "2026-01-02T10:00:00.000Z",
};

function pastEntry(status: ClosedWaitlistEntry["status"], title: string, closedAt: string | null): ClosedWaitlistEntry {
  return { ...WAITING_ENTRY, referenceId: `past-${title}`, title, status, closedAt };
}

describe("WaitlistSection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the waiting entries with the position and Leave", async () => {
    stubLoans(() => Response.json(emptyBorrowings({ waitlist: [WAITING_ENTRY] })));
    renderApp("/me/loans");

    expect(await screen.findByRole("heading", { name: "Waitlist" })).toBeInTheDocument();
    expect(screen.getByText("The Kitchen God's Wife")).toBeInTheDocument();
    expect(screen.getByText("position 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave waitlist of The Kitchen God's Wife" })).toBeInTheDocument();
    expect(screen.queryByText("No holds or loans yet")).not.toBeInTheDocument();
  });

  it("leaves from the row and refetches the borrowings", async () => {
    const fetchMock = stubLoans(() => Response.json(emptyBorrowings({ waitlist: [WAITING_ENTRY] })), {
      "DELETE /references/r7/waitlist": () => new Response(null, { status: 204 }),
    });
    renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Leave waitlist of The Kitchen God's Wife" }));

    await vi.waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/me/borrowings")).toHaveLength(2);
    });
    expect(callsTo(fetchMock, "DELETE", "/references/r7/waitlist")).toHaveLength(1);
  });

  it("shows no waitlist section when there are no waiting entries", async () => {
    stubLoans(() => Response.json(emptyBorrowings()));
    renderApp("/me/loans");

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Waitlist" })).not.toBeInTheDocument();
  });

  it("shows the past entries in History with the closing date", async () => {
    stubLoans(() =>
      Response.json(
        emptyBorrowings({
          pastWaitlist: [
            pastEntry("PROMOTED", "Promoted Book", "2026-01-10T09:00:00.000Z"),
            pastEntry("LEFT", "Left Book", "2026-01-09T09:00:00.000Z"),
            pastEntry("CANCELLED", "Cancelled Book", "2026-01-08T09:00:00.000Z"),
          ],
        }),
      ),
    );
    renderApp("/me/loans");

    expect(await screen.findByRole("heading", { name: "History" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Past waitlist" })).toBeInTheDocument();
    expect(screen.getByText("promoted 10 Jan 2026")).toBeInTheDocument();
    expect(screen.getByText("left 9 Jan 2026")).toBeInTheDocument();
    expect(screen.getByText("cancelled 8 Jan 2026")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Waitlist" })).not.toBeInTheDocument();
    expect(screen.queryByText("No holds or loans yet")).not.toBeInTheDocument();
  });
});
