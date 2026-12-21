import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { borrowing } from "#src/features/loans/loans-test-helpers";
import { callsTo } from "#src/test/api-calls";
import { LIBRARIAN, renderApp, sessionOf, stubApi } from "#src/test/render-app";
import type { DeskBorrowing } from "#src/features/circulation/circulation-api";
import type { HistoryPage } from "./history-api";

function historyRow(overrides: Partial<DeskBorrowing>): DeskBorrowing {
  return { ...borrowing({}), memberEmail: "anna@example.com", lateDays: 0, ...overrides };
}

describe("History page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("marks as none the closing and the late fees of a hold without due date", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /borrowings": () => Response.json({ items: [historyRow({ id: "h", title: "Open hold" })], nextCursor: null }),
    });
    renderApp("/history");

    expect(await screen.findByText("Open hold")).toBeInTheDocument();
    expect(screen.getAllByRole("cell", { name: "none" })).toHaveLength(2);
  });

  it("sends the email filter and shows the returned rows", async () => {
    let releaseFirstResponse = (): void => undefined;
    const firstResponseGate = new Promise<void>((resolve) => {
      releaseFirstResponse = resolve;
    });
    const fetchMock = stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /borrowings": async ({ url }) => {
        const filtered = url.searchParams.get("email") !== null;
        if (!filtered) {
          await firstResponseGate;
        }
        const items = [historyRow(filtered ? { id: "b", title: "Anna only" } : { id: "a", title: "Everyone" })];
        return Response.json({ items, nextCursor: null } satisfies HistoryPage);
      },
    });
    renderApp("/history");

    expect(await screen.findByRole("status")).toHaveTextContent("Loading");
    releaseFirstResponse();
    expect(await screen.findByText("Everyone")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Loans history" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Loans history" })).toHaveAttribute("tabindex", "0");
    fireEvent.change(screen.getByLabelText("Member email"), { target: { value: "anna@example.com" } });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "RETURNED" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(await screen.findByText("Anna only")).toBeInTheDocument();
    expect(screen.queryByText("Everyone")).not.toBeInTheDocument();
    const lastUrl = new URL(callsTo(fetchMock, "GET", "/borrowings").at(-1)?.[0] ?? "", "http://localhost");
    expect(lastUrl.searchParams.get("email")).toBe("anna@example.com");
    expect(lastUrl.searchParams.get("status")).toBe("RETURNED");
  });

  it("shows the late fees of a returned loan even when they are zero", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /borrowings": () =>
        Response.json({
          items: [historyRow({ id: "a", title: "Clean return", status: "RETURNED", lateFeesCents: 0 })],
          nextCursor: null,
        } satisfies HistoryPage),
    });
    renderApp("/history");

    expect(await screen.findByRole("cell", { name: "€0.00" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Returned" })).toBeInTheDocument();
  });

  it("follows the next cursor on Load more and appends the rows", async () => {
    const fetchMock = stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /borrowings": ({ url }) => {
        const page: HistoryPage =
          url.searchParams.get("cursor") === null
            ? { items: [historyRow({ id: "a", title: "First page" })], nextCursor: "cursor-2" }
            : { items: [historyRow({ id: "b", title: "Second page" })], nextCursor: null };
        return Response.json(page);
      },
    });
    renderApp("/history");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Second page")).toBeInTheDocument();
    expect(screen.getByText("First page")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    });
    const cursors = callsTo(fetchMock, "GET", "/borrowings").map(([input]) =>
      new URL(input, "http://localhost").searchParams.get("cursor"),
    );
    expect(cursors).toEqual([null, "cursor-2"]);
  });
});
