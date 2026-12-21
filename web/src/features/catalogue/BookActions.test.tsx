import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LIBRARIAN,
  MEMBER,
  errorResponse,
  renderApp,
  sessionOf,
  stubApi,
  type StubbedHandler,
} from "#src/test/render-app";
import { referencesKeys, type ReferenceDetail } from "./references-api";

const FREE_BOOK: ReferenceDetail = {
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

const HELD_BORROWING = { id: "b1", status: "HELD", holdExpiresAt: "2026-01-05T22:30:00.000Z", dueDate: null } as const;

function countCalls(fetchMock: ReturnType<typeof stubApi>, method: string, path: string): number {
  return fetchMock.mock.calls.filter(([input, init]) => {
    return (init?.method ?? "GET") === method && new URL(input, "http://localhost").pathname === `/api/v1${path}`;
  }).length;
}

function stubBook(user: typeof MEMBER, extra: Record<string, StubbedHandler>, book: ReferenceDetail = FREE_BOOK) {
  return stubApi({
    ...sessionOf(user),
    "GET /references/2": () => Response.json(book),
    ...extra,
  });
}

describe("BookActions", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("places a hold with an empty body and refreshes the book, the searches and the member", async () => {
    let held = false;
    const fetchMock = stubBook(MEMBER, {
      "GET /references/2": () => Response.json(held ? { ...FREE_BOOK, myBorrowing: HELD_BORROWING } : FREE_BOOK),
      "POST /references/2/holds": () => {
        held = true;
        return Response.json({ id: "b1" }, { status: 201 });
      },
    });
    const { queryClient } = renderApp("/references/2");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    fireEvent.click(await screen.findByRole("button", { name: "Hold (€3.00)" }));

    expect(await screen.findByText("On hold for you until 5 Jan 23:30")).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(post?.[1]?.body).toBe("{}");
    expect(countCalls(fetchMock, "GET", "/references/2")).toBe(2);
    expect(countCalls(fetchMock, "GET", "/auth/me")).toBe(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referencesKeys.searches });
    expect(screen.getByRole("button", { name: "Hold (€3.00)" })).toBeDisabled();
    const reasonId = screen.getByRole("button", { name: "Hold (€3.00)" }).getAttribute("aria-describedby");
    expect(document.getElementById(reasonId ?? "")?.textContent).not.toBe("");
  });

  it("shows the mapped message on a 409 and refetches the book", async () => {
    const fetchMock = stubBook(MEMBER, {
      "POST /references/2/holds": () =>
        errorResponse(409, "NO_COPY_AVAILABLE", "No copy available, you can join the waitlist"),
    });
    renderApp("/references/2");

    fireEvent.click(await screen.findByRole("button", { name: "Hold (€3.00)" }));

    expect(await screen.findByText("No copy available, you can join the waitlist")).toBeInTheDocument();
    await waitFor(() => {
      expect(countCalls(fetchMock, "GET", "/references/2")).toBe(2);
    });
  });

  it("renders the reason and disables the button when the member cannot hold", async () => {
    stubBook({ ...MEMBER, balanceCents: 250 }, {});
    renderApp("/references/2");

    const button = await screen.findByRole("button", { name: "Hold (€3.00)" });

    expect(button).toBeDisabled();
    const reasonId = button.getAttribute("aria-describedby");
    expect(reasonId).not.toBeNull();
    expect(document.getElementById(reasonId ?? "")?.textContent).not.toBe("");
  });

  it("links to the wallet when the balance is too low for the hold fee", async () => {
    stubBook({ ...MEMBER, balanceCents: 250 }, {});
    renderApp("/references/2");

    await screen.findByRole("button", { name: "Hold (€3.00)" });

    const link = within(screen.getByRole("main")).getByRole("link", { name: "Top up your wallet" });
    expect(link).toHaveAttribute("href", "/wallet");
  });

  it("links to the wallet when the balance is negative", async () => {
    stubBook({ ...MEMBER, balanceCents: -100 }, {});
    renderApp("/references/2");

    await screen.findByRole("button", { name: "Hold (€3.00)" });

    expect(within(screen.getByRole("main")).getByRole("link", { name: "Top up your wallet" })).toBeInTheDocument();
  });

  it("offers no wallet link when the hold is refused for another reason", async () => {
    stubBook({ ...MEMBER, balanceCents: 1000 }, {}, { ...FREE_BOOK, myBorrowing: HELD_BORROWING });
    renderApp("/references/2");

    await screen.findByRole("button", { name: "Hold (€3.00)" });

    expect(screen.queryByRole("link", { name: "Top up your wallet" })).not.toBeInTheDocument();
  });

  it("offers no hold button when no copy is free", async () => {
    stubBook(MEMBER, {}, { ...FREE_BOOK, freeCopies: 0 });
    renderApp("/references/2");

    await screen.findByText("0 of 4 copies free");

    expect(screen.queryByRole("button", { name: /Hold/ })).not.toBeInTheDocument();
  });

  it("shows only Edit to a librarian", async () => {
    stubBook(LIBRARIAN, {});
    renderApp("/references/2");

    expect(await screen.findByRole("link", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hold/ })).not.toBeInTheDocument();
  });
});
