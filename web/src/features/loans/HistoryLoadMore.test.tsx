import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { borrowingsKeys } from "#src/features/circulation/circulation-api";
import { errorResponse, renderApp } from "#src/test/render-app";
import { callsTo } from "#src/test/api-calls";
import { borrowing, emptyBorrowings, stubLoans } from "./loans-test-helpers";

describe("My loans history", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads more history without duplicating items", async () => {
    const first = borrowing({ id: "h1", status: "RETURNED", title: "Alpha", closedAt: "2026-01-10T10:00:00.000Z", lateFeesCents: 40 });
    const second = borrowing({ id: "h2", status: "EXPIRED", title: "Beta", closedAt: "2026-01-08T10:00:00.000Z" });
    const fetchMock = stubLoans(
      (request) => request.url.searchParams.get("cursor") === "next"
        ? Response.json(emptyBorrowings({ history: { items: [first, second], nextCursor: null } }))
        : Response.json(emptyBorrowings({ history: { items: [first], nextCursor: "next" } })),
    );
    renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Beta")).toBeInTheDocument();
    expect(screen.getAllByText("Alpha")).toHaveLength(1);
    expect(screen.getByText("returned 10 Jan 2026")).toBeInTheDocument();
    expect(screen.getByText("expired 8 Jan 2026")).toBeInTheDocument();
    expect(screen.getByText("late fees €0.40")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, "GET", "/me/borrowings")).toHaveLength(2);
  });

  it("keeps the loaded history rows after the borrowings refetch", async () => {
    let shifted = false;
    const first = borrowing({ id: "h1", status: "RETURNED", title: "Alpha", closedAt: "2026-01-10T10:00:00.000Z" });
    const second = borrowing({ id: "h2", status: "EXPIRED", title: "Beta", closedAt: "2026-01-08T10:00:00.000Z" });
    const newest = borrowing({ id: "h0", status: "RETURNED", title: "Newest", closedAt: "2026-01-11T10:00:00.000Z" });
    const fetchMock = stubLoans((request) => {
      if (request.url.searchParams.get("cursor") === "next") {
        return Response.json(emptyBorrowings({ history: { items: [first, second], nextCursor: null } }));
      }
      const items = shifted ? [newest, first] : [first];
      return Response.json(emptyBorrowings({ history: { items, nextCursor: "next" } }));
    });
    const { queryClient } = renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByText("Beta");
    shifted = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: borrowingsKeys.all });
    });

    expect(await screen.findByText("Newest")).toBeInTheDocument();
    expect(screen.getAllByText("Alpha")).toHaveLength(1);
    expect(screen.getAllByText("Beta")).toHaveLength(1);
    expect(callsTo(fetchMock, "GET", "/me/borrowings")).toHaveLength(4);
  });

  it("shows the server message when loading more history fails and keeps the rows", async () => {
    const first = borrowing({ id: "h1", status: "RETURNED", title: "Alpha", closedAt: "2026-01-10T10:00:00.000Z" });
    stubLoans((request) =>
      request.url.searchParams.get("cursor") === "next"
        ? errorResponse(500, "INTERNAL_ERROR", "Server broke")
        : Response.json(emptyBorrowings({ history: { items: [first], nextCursor: "next" } })),
    );
    renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Server broke");
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load more" })).toBeEnabled();
  });
});
