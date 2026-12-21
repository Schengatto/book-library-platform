import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { referencesKeys } from "#src/features/catalogue/references-api";
import { borrowingsKeys } from "#src/features/circulation/circulation-api";
import { errorResponse, renderApp } from "#src/test/render-app";
import { callsTo } from "#src/test/api-calls";
import { borrowing, emptyBorrowings, stubLoans } from "./loans-test-helpers";

describe("MyLoansPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the commitments, a held hold with its expiry and Cancel, and no empty message", async () => {
    stubLoans(() => Response.json(emptyBorrowings({ holds: [borrowing({})] })));
    renderApp("/me/loans");

    expect(await screen.findByRole("heading", { name: "My loans" })).toBeInTheDocument();
    expect(screen.getByText("2 of 3 used")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Holds" })).toBeInTheDocument();
    expect(screen.getByText("until 5 Jan 23:30")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel hold on Goblet of Fire" })).toBeInTheDocument();
    expect(screen.queryByText("No holds or loans yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Loans" })).not.toBeInTheDocument();
  });

  it("shows an expired hold without Cancel", async () => {
    stubLoans(() => Response.json(emptyBorrowings({ holds: [borrowing({ status: "EXPIRED" })] })));
    renderApp("/me/loans");

    expect(await screen.findByText("Expired")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancel/ })).not.toBeInTheDocument();
  });

  it("cancels a hold with an empty body and refetches the borrowings and the member", async () => {
    let cancelled = false;
    const fetchMock = stubLoans(
      () => Response.json(emptyBorrowings({ holds: cancelled ? [] : [borrowing({})] })),
      {
        "POST /borrowings/b1/cancel": () => {
          cancelled = true;
          return Response.json(borrowing({ status: "CANCELLED" }));
        },
      },
    );
    const { queryClient } = renderApp("/me/loans");
    queryClient.setQueryData(referencesKeys.detail("r1"), { id: "r1" });
    queryClient.setQueryData(referencesKeys.detail("r2"), { id: "r2" });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel hold on Goblet of Fire" }));

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
    expect(queryClient.getQueryState(referencesKeys.detail("r1"))?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(referencesKeys.detail("r2"))?.isInvalidated).toBe(false);
    expect(callsTo(fetchMock, "POST", "/borrowings/b1/cancel")[0]?.[1]?.body).toBe("{}");
    expect(callsTo(fetchMock, "GET", "/me/borrowings")).toHaveLength(2);
    expect(callsTo(fetchMock, "GET", "/auth/me")).toHaveLength(2);
  });

  it("marks the search results and the latest publications stale after a cancel", async () => {
    let cancelled = false;
    stubLoans(() => Response.json(emptyBorrowings({ holds: cancelled ? [] : [borrowing({})] })), {
      "POST /borrowings/b1/cancel": () => {
        cancelled = true;
        return Response.json(borrowing({ status: "CANCELLED" }));
      },
    });
    const { queryClient } = renderApp("/me/loans");
    const searchKey = [...referencesKeys.searches, "harry"];
    queryClient.setQueryData(searchKey, { items: [] });
    queryClient.setQueryData(referencesKeys.latest, { items: [] });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel hold on Goblet of Fire" }));

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
    expect(queryClient.getQueryState(searchKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(referencesKeys.latest)?.isInvalidated).toBe(true);
  });

  it("shows the server message when the hold expired meanwhile and refetches", async () => {
    const fetchMock = stubLoans(() => Response.json(emptyBorrowings({ holds: [borrowing({})] })), {
      "POST /borrowings/b1/cancel": () => errorResponse(409, "HOLD_EXPIRED", "This hold has expired"),
    });
    renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel hold on Goblet of Fire" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("This hold has expired");
    });
    await waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/me/borrowings")).toHaveLength(2);
    });
  });

  it("keeps the refusal message after the cancelled hold leaves the list", async () => {
    let gone = false;
    stubLoans(() => Response.json(emptyBorrowings({ holds: gone ? [] : [borrowing({})] })), {
      "POST /borrowings/b1/cancel": () => {
        gone = true;
        return errorResponse(404, "NOT_FOUND", "No active hold");
      },
    });
    renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel hold on Goblet of Fire" }));

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("No active hold");
  });

  it("sends a member without holds or loans to the catalogue", async () => {
    stubLoans(() => Response.json(emptyBorrowings({})));
    renderApp("/me/loans");

    expect(await screen.findByText("Hold a book from the catalogue and pick it up at the desk")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse the catalogue" })).toHaveAttribute("href", "/");
  });

  it("clears the refusal message after a successful cancel", async () => {
    let attempts = 0;
    stubLoans(() => Response.json(emptyBorrowings({ holds: [borrowing({}), borrowing({ id: "b2", title: "Dune" })] })), {
      "POST /borrowings/b1/cancel": () => errorResponse(409, "HOLD_EXPIRED", "This hold has expired"),
      "POST /borrowings/b2/cancel": () => {
        attempts += 1;
        return Response.json(borrowing({ id: "b2", status: "CANCELLED" }));
      },
    });
    renderApp("/me/loans");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel hold on Goblet of Fire" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This hold has expired");
    fireEvent.click(screen.getByRole("button", { name: "Cancel hold on Dune" }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(attempts).toBe(1);
  });

  it("shows a loan with its due date and late fees only when there are some", async () => {
    stubLoans(() =>
      Response.json(
        emptyBorrowings({
          loans: [
            borrowing({ id: "l1", status: "ON_LOAN", title: "Flu", dueDate: "2026-02-17", lateFeesCents: 40 }),
            borrowing({ id: "l2", status: "ON_LOAN", title: "Dune", dueDate: "2026-02-20" }),
          ],
        }),
      ),
    );
    renderApp("/me/loans");

    expect(await screen.findByRole("heading", { name: "Loans" })).toBeInTheDocument();
    expect(screen.getByText("due 17 Feb 2026")).toBeInTheDocument();
    expect(screen.getByText("due 20 Feb 2026")).toBeInTheDocument();
    expect(screen.getAllByText(/late fees/)).toHaveLength(1);
    expect(screen.getByText("late fees €0.40")).toBeInTheDocument();
  });

  it("shows the posted days late next to the late fees only on a late loan", async () => {
    stubLoans(() =>
      Response.json(
        emptyBorrowings({
          loans: [
            borrowing({ id: "l1", status: "ON_LOAN", title: "Flu", dueDate: "2026-02-17", lateDaysPosted: 15, lateFeesCents: 300 }),
            borrowing({ id: "l2", status: "ON_LOAN", title: "Dune", dueDate: "2026-02-20" }),
          ],
        }),
      ),
    );
    renderApp("/me/loans");

    expect(await screen.findByText("15 days late")).toBeInTheDocument();
    expect(screen.getByText("late fees €3.00")).toBeInTheDocument();
    expect(screen.getAllByText(/days? late$/)).toHaveLength(1);
  });

  it("shows a purchased loan in the history with its late fees", async () => {
    const purchased = borrowing({
      id: "h1",
      status: "PURCHASED",
      title: "Flu",
      closedAt: "2026-03-10T10:00:00.000Z",
      lateDaysPosted: 60,
      lateFeesCents: 2000,
    });
    stubLoans(() => Response.json(emptyBorrowings({ history: { items: [purchased], nextCursor: null } })));
    renderApp("/me/loans");

    expect(await screen.findByText("purchased 10 Mar 2026")).toBeInTheDocument();
    expect(screen.getByText("late fees €20.00")).toBeInTheDocument();
  });

  it("shows the empty state", async () => {
    stubLoans(() => Response.json(emptyBorrowings()));
    renderApp("/me/loans");

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
  });

  it("keeps the lists and shows a small error when a background refetch fails", async () => {
    let failing = false;
    stubLoans(() =>
      failing ? errorResponse(500, "INTERNAL_ERROR", "Server broke") : Response.json(emptyBorrowings({ holds: [borrowing({})] })),
    );
    const { queryClient } = renderApp("/me/loans");
    await screen.findByText("Goblet of Fire");

    failing = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: borrowingsKeys.all });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("Server broke");
    expect(screen.getByRole("heading", { name: "My loans" })).toBeInTheDocument();
    expect(screen.getByText("Goblet of Fire")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows the error with a retry", async () => {
    let failing = true;
    stubLoans(() => (failing ? errorResponse(500, "INTERNAL_ERROR", "Server broke") : Response.json(emptyBorrowings())));
    renderApp("/me/loans");

    expect(await screen.findByRole("alert")).toHaveTextContent("Server broke");
    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
  });
});
