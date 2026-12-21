import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeskBorrowing } from "#src/features/circulation/circulation-api";
import { borrowing } from "#src/features/loans/loans-test-helpers";
import { callsTo } from "#src/test/api-calls";
import { referencesKeys } from "#src/features/catalogue/references-api";
import { errorResponse, LIBRARIAN, renderApp, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";
import type { DeskResult } from "./desk-api";

function deskRow(overrides: Partial<DeskBorrowing>): DeskBorrowing {
  return { ...borrowing({}), memberEmail: "anna@example.com", lateDays: 0, ...overrides };
}

function stubDesk(desk: () => DeskResult, extra: Record<string, StubbedHandler> = {}) {
  return stubApi({
    ...sessionOf(LIBRARIAN),
    "GET /desk/borrowings": () => Response.json(desk()),
    ...extra,
  });
}

async function searchByEmail(email: string) {
  fireEvent.change(await screen.findByLabelText("Member email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
}

describe("Desk page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("searches by member email and shows the new due date after confirming a pickup", async () => {
    const hold = deskRow({ id: "h1", title: "Clara Callan" });
    const loan = deskRow({ id: "h1", title: "Clara Callan", status: "ON_LOAN", dueDate: "2026-01-20" });
    let pickedUp = false;
    const fetchMock = stubDesk(() => (pickedUp ? { holds: [], loans: [loan] } : { holds: [hold], loans: [] }), {
      "POST /borrowings/h1/pickup": () => {
        pickedUp = true;
        return Response.json(loan);
      },
    });
    renderApp("/desk");

    await searchByEmail("anna@example.com");
    fireEvent.click(await screen.findByRole("button", { name: "Confirm pickup of Clara Callan" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Clara Callan: pickup confirmed, due 20 Jan 2026");
    });
    expect(await screen.findByRole("button", { name: "Record return of Clara Callan" })).toBeInTheDocument();
    expect(callsTo(fetchMock, "GET", "/desk/borrowings")[0]?.[0]).toBe("/api/v1/desk/borrowings?email=anna%40example.com");
  });

  it("shows the empty state before the first search and hides it after a search", async () => {
    stubDesk(() => ({ holds: [], loans: [] }));
    renderApp("/desk");

    expect(await screen.findByText("Search a member or a book")).toBeInTheDocument();
    await searchByEmail("anna@example.com");

    await waitFor(() => {
      expect(screen.queryByText("Search a member or a book")).not.toBeInTheDocument();
    });
  });

  it("shows an expired hold with no confirm button", async () => {
    stubDesk(() => ({ holds: [deskRow({ title: "Clara Callan", status: "EXPIRED" })], loans: [] }));
    renderApp("/desk");

    await searchByEmail("anna@example.com");

    expect(await screen.findByText(/this hold cannot be confirmed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Confirm pickup/ })).not.toBeInTheDocument();
  });

  it("shows the expired message when the server refuses a pickup with HOLD_EXPIRED", async () => {
    stubDesk(() => ({ holds: [deskRow({ title: "Clara Callan" })], loans: [] }), {
      "POST /borrowings/b1/pickup": () => errorResponse(409, "HOLD_EXPIRED", "Hold expired"),
    });
    renderApp("/desk");

    await searchByEmail("anna@example.com");
    fireEvent.click(await screen.findByRole("button", { name: "Confirm pickup of Clara Callan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Clara Callan: This hold has expired");
  });

  it("shows the days late from the server next to the late fees of a loan", async () => {
    stubDesk(() => ({
      holds: [],
      loans: [
        deskRow({ id: "l1", title: "Decision in Normandy", status: "ON_LOAN", dueDate: "2026-01-02", lateDays: 15, lateFeesCents: 300 }),
        deskRow({ id: "l2", title: "Clara Callan", status: "ON_LOAN", dueDate: "2026-01-20" }),
      ],
    }));
    renderApp("/desk");

    await searchByEmail("anna@example.com");

    expect(await screen.findByText("15 days late")).toBeInTheDocument();
    expect(screen.getByText("late fees €3.00")).toBeInTheDocument();
    expect(screen.getAllByText(/days? late$/)).toHaveLength(1);
  });

  it("shows the final late fees after recording a return", async () => {
    const loan = deskRow({ id: "l1", title: "Decision in Normandy", status: "ON_LOAN", dueDate: "2026-01-02" });
    let returned = false;
    stubDesk(() => ({ holds: [], loans: returned ? [] : [loan] }), {
      "POST /borrowings/l1/return": () => {
        returned = true;
        return Response.json({ ...loan, status: "RETURNED", lateFeesCents: 300 });
      },
    });
    renderApp("/desk");

    await searchByEmail("anna@example.com");
    fireEvent.click(await screen.findByRole("button", { name: "Record return of Decision in Normandy" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Decision in Normandy: returned, late fees €3.00");
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Record return/ })).not.toBeInTheDocument();
    });
  });

  it("shows the purchased message when the server refuses a return with LOAN_PURCHASED", async () => {
    stubDesk(() => ({ holds: [], loans: [deskRow({ title: "Decision in Normandy", status: "ON_LOAN" })] }), {
      "POST /borrowings/b1/return": () => errorResponse(409, "LOAN_PURCHASED", "Purchased"),
    });
    renderApp("/desk");

    await searchByEmail("anna@example.com");
    fireEvent.click(await screen.findByRole("button", { name: "Record return of Decision in Normandy" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Decision in Normandy: This book was purchased through late fees and belongs to the member");
  });

  it("invalidates the reference detail and the reference searches after a return", async () => {
    const loan = deskRow({ id: "l1", referenceId: "ref-9", title: "Decision in Normandy", status: "ON_LOAN" });
    stubDesk(() => ({ holds: [], loans: [loan] }), {
      "POST /borrowings/l1/return": () => Response.json({ ...loan, status: "RETURNED" }),
    });
    const { queryClient } = renderApp("/desk");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await searchByEmail("anna@example.com");
    fireEvent.click(await screen.findByRole("button", { name: "Record return of Decision in Normandy" }));

    await waitFor(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: referencesKeys.detail("ref-9") });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referencesKeys.searches });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: referencesKeys.all });
  });

  it("shows a plain message when the hold or loan is no longer active", async () => {
    stubDesk(() => ({ holds: [deskRow({ title: "Clara Callan" })], loans: [] }), {
      "POST /borrowings/b1/pickup": () => errorResponse(404, "NOT_FOUND", "No active hold"),
    });
    renderApp("/desk");

    await searchByEmail("anna@example.com");
    fireEvent.click(await screen.findByRole("button", { name: "Confirm pickup of Clara Callan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Clara Callan: This hold or loan is no longer active");
  });

  it("refetches when the same search is submitted again", async () => {
    const fetchMock = stubDesk(() => ({ holds: [], loans: [] }));
    renderApp("/desk");

    await searchByEmail("anna@example.com");
    await screen.findByRole("region", { name: "Holds to collect" });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/desk/borrowings")).toHaveLength(2);
    });
  });

  it("asks for an email or an ISBN when Search is pressed with both empty", async () => {
    const fetchMock = stubDesk(() => ({ holds: [], loans: [] }));
    renderApp("/desk");

    fireEvent.click(await screen.findByRole("button", { name: "Search" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a member email or an ISBN");
    expect(callsTo(fetchMock, "GET", "/desk/borrowings")).toHaveLength(0);
  });

  it("shows a rejected search without a Retry button and keeps Retry for server errors", async () => {
    let failure = errorResponse(400, "VALIDATION_ERROR", "Invalid ISBN");
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /desk/borrowings": () => failure,
    });
    renderApp("/desk");

    fireEvent.change(await screen.findByLabelText("ISBN"), { target: { value: "bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid ISBN");
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();

    failure = errorResponse(500, "INTERNAL_ERROR", "Something went wrong");
    fireEvent.change(screen.getByLabelText("ISBN"), { target: { value: "bad2" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("searches by ISBN", async () => {
    const fetchMock = stubDesk(() => ({ holds: [], loans: [] }));
    renderApp("/desk");

    fireEvent.change(await screen.findByLabelText("ISBN"), { target: { value: "0439139600" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/desk/borrowings")[0]?.[0]).toBe("/api/v1/desk/borrowings?isbn=0439139600");
    });
    expect(within(await screen.findByRole("region", { name: "Holds to collect" })).getByText("None")).toBeInTheDocument();
  });
});
