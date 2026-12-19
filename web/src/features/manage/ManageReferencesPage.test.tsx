import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SearchItem } from "#src/features/catalogue/references-api";
import { LIBRARIAN, errorResponse, renderApp, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";

const CLARA: SearchItem = {
  id: "5",
  isbn: "0002005018",
  title: "Clara Callan",
  author: "Richard Bruce Wright",
  year: 2001,
  copies: 4,
  freeCopies: 2,
};

function stubLibrarian(handlers: Record<string, StubbedHandler> = {}) {
  return stubApi({
    ...sessionOf(LIBRARIAN),
    "GET /references": () => Response.json({ items: [CLARA], nextCursor: null }),
    ...handlers,
  });
}

async function openDeleteDialog(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  return screen.findByRole("dialog");
}

describe("ManageReferencesPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the matches with Edit and Delete and links to the empty form", async () => {
    stubLibrarian();
    const { router } = renderApp("/manage/references?title=clara");

    expect(await screen.findByRole("link", { name: "Edit" })).toHaveAttribute("href", "/manage/references/5/edit");

    fireEvent.click(screen.getByRole("link", { name: "Add reference" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/manage/references/new");
    });
    expect(await screen.findByLabelText("ISBN")).toHaveValue("");
  });

  it("asks for confirmation before deleting and sends nothing on Cancel", async () => {
    const fetchMock = stubLibrarian();
    renderApp("/manage/references?title=clara");

    const dialog = await openDeleteDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
  });

  it("shows REFERENCE_IN_USE inside the dialog and keeps it open", async () => {
    stubLibrarian({
      "DELETE /references/5": () =>
        errorResponse(409, "REFERENCE_IN_USE", "Reference has copies on hold or on loan", { committed: 2 }),
    });
    renderApp("/manage/references?title=clara");

    const dialog = await openDeleteDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm delete" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Reference has copies on hold or on loan");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("deletes with a JSON content type, closes the dialog and reloads the list", async () => {
    let remaining = [CLARA];
    const fetchMock = stubLibrarian({
      "GET /references": () => Response.json({ items: remaining, nextCursor: null }),
      "DELETE /references/5": () => {
        remaining = [];
        return new Response(null, { status: 204 });
      },
    });
    renderApp("/manage/references?title=clara");

    const dialog = await openDeleteDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm delete" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(await screen.findByText("No results")).toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
    expect(new Headers(deleteCall?.[1]?.headers).get("Content-Type")).toBe("application/json");
  });

  it("refetches the list after a 409 so the page shows the real state", async () => {
    let listCalls = 0;
    stubLibrarian({
      "GET /references": () => {
        listCalls += 1;
        return Response.json({ items: [CLARA], nextCursor: null });
      },
      "DELETE /references/5": () => errorResponse(409, "REFERENCE_IN_USE", "Reference has copies on hold or on loan"),
    });
    renderApp("/manage/references?title=clara");

    const dialog = await openDeleteDialog();
    const callsBeforeDelete = listCalls;
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm delete" }));

    await within(dialog).findByRole("alert");
    await waitFor(() => {
      expect(listCalls).toBeGreaterThan(callsBeforeDelete);
    });
  });

  it("goes back from a book to the manage list with the search kept", async () => {
    stubLibrarian({
      "GET /references/5": () => Response.json({ ...CLARA, publisher: "Vintage", retailPriceCents: 1500, committed: 2 }),
    });
    const { router } = renderApp("/manage/references?title=clara");

    fireEvent.click(await screen.findByRole("link", { name: CLARA.title }));
    fireEvent.click(await screen.findByRole("link", { name: "Back to results" }));

    await waitFor(() => {
      expect(router.state.location.pathname + router.state.location.search).toBe("/manage/references?title=clara");
    });
  });
});
