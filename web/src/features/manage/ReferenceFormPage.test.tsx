import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { spineColour } from "#src/components/book-spine-colour";
import { LIBRARIAN, errorResponse, renderApp, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";
import type { ReferenceDetail } from "#src/features/catalogue/references-api";

const CLARA: ReferenceDetail = {
  id: "5",
  isbn: "0002005018",
  title: "Clara Callan",
  author: "Richard Bruce Wright",
  year: 2001,
  publisher: "HarperFlamingo Canada",
  retailPriceCents: 2000,
  copies: 4,
  committed: 3,
  freeCopies: 1,
  myBorrowing: null,
  myWaitlist: null,
};

function stubLibrarian(handlers: Record<string, StubbedHandler> = {}) {
  return stubApi({
    ...sessionOf(LIBRARIAN),
    "GET /references/5": () => Response.json(CLARA),
    "GET /references": () => Response.json({ items: [CLARA], nextCursor: null }),
    ...handlers,
  });
}

function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function save(): void {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
}

describe("ReferenceFormPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens the add form with defaults and an editable ISBN", async () => {
    stubLibrarian();
    renderApp("/manage/references/new");

    expect(await screen.findByRole("heading", { name: "Add reference" })).toBeInTheDocument();
    expect(screen.getByLabelText("ISBN")).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText("Retail price (EUR)")).toHaveValue("20.00");
    expect(screen.getByLabelText("Copies")).toHaveValue("4");
  });

  it("groups the fields under Book and Stock", async () => {
    stubLibrarian();
    renderApp("/manage/references/new");

    const book = await screen.findByRole("group", { name: "Book" });
    expect(within(book).getByLabelText("ISBN")).toBeInTheDocument();
    expect(within(book).getByLabelText("Publisher")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Stock" })).getByLabelText("Copies")).toBeInTheDocument();
  });

  it("shows placeholders on the preview and updates it while typing", async () => {
    stubLibrarian();
    renderApp("/manage/references/new");

    const cover = await screen.findByTestId("book-cover");
    expect(within(cover).getByText("Title").tagName).toBe("EM");
    expect(within(cover).getByText("Author").tagName).toBe("EM");
    fill("ISBN", "0002005018");
    fill("Title", "Clara Callan");
    fill("Author", "Richard Bruce Wright");

    expect(within(cover).getByText("Clara Callan")).toBeInTheDocument();
    expect(within(cover).getByText("Richard Bruce Wright")).toBeInTheDocument();
    expect(cover).toHaveStyle({ backgroundColor: spineColour("0002005018") });
  });

  it("creates the reference and returns to the list", async () => {
    const fetchMock = stubLibrarian({ "POST /references": () => Response.json(CLARA, { status: 201 }) });
    const { router } = renderApp("/manage/references/new");
    await screen.findByRole("heading", { name: "Add reference" });

    fill("ISBN", "0002005018");
    fill("Title", "Clara Callan");
    fill("Author", "Richard Bruce Wright");
    fill("Retail price (EUR)", "12,50");
    save();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/manage/references");
    });
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST" && typeof init.body === "string" && init.body.includes("isbn"));
    expect(JSON.parse(postCall?.[1]?.body as string)).toMatchObject({
      isbn: "0002005018",
      title: "Clara Callan",
      year: null,
      retailPriceCents: 1250,
      copies: 4,
    });
  });

  it("shows ISBN_TAKEN next to the ISBN field", async () => {
    stubLibrarian({ "POST /references": () => errorResponse(409, "ISBN_TAKEN", "ISBN already in the catalogue", { field: "isbn" }) });
    renderApp("/manage/references/new");
    await screen.findByRole("heading", { name: "Add reference" });
    fill("ISBN", "0002005018");

    save();

    await waitFor(() => {
      expect(screen.getByLabelText("ISBN")).toHaveAccessibleDescription("ISBN already in the catalogue");
    });
  });

  it("maps the VALIDATION_ERROR issues to their fields", async () => {
    stubLibrarian({
      "POST /references": () =>
        errorResponse(400, "VALIDATION_ERROR", "Validation failed", {
          issues: [
            { path: ["title"], message: "Too small: expected string to have >=1 characters" },
            { path: ["isbn"], message: "Invalid ISBN" },
            { path: [], message: "Unrecognized key" },
          ],
        }),
    });
    renderApp("/manage/references/new");
    await screen.findByRole("heading", { name: "Add reference" });

    save();

    await waitFor(() => {
      expect(screen.getByLabelText("Title")).toHaveAccessibleDescription(/Too small/);
    });
    expect(screen.getByLabelText("ISBN")).toHaveAccessibleDescription("Invalid ISBN");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("rejects an invalid price before sending anything", async () => {
    const fetchMock = stubLibrarian();
    renderApp("/manage/references/new");
    await screen.findByRole("heading", { name: "Add reference" });
    fill("Retail price (EUR)", "0");

    save();

    expect(await screen.findByText(/Enter a price above 0/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("locks the ISBN on edit and shows how many copies are committed", async () => {
    stubLibrarian();
    renderApp("/manage/references/5/edit");

    expect(await screen.findByRole("heading", { name: "Edit reference" })).toBeInTheDocument();
    expect(screen.getByLabelText("ISBN")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("ISBN")).toHaveValue("0002005018");
    expect(screen.getByText("(3 held or on loan)")).toBeInTheDocument();
    expect(screen.getByLabelText("Retail price (EUR)")).toHaveValue("20.00");
  });

  it("sends the edit without the ISBN and shows COPIES_BELOW_COMMITTED next to Copies", async () => {
    const fetchMock = stubLibrarian({
      "PATCH /references/5": () =>
        errorResponse(409, "COPIES_BELOW_COMMITTED", "Copies cannot be lower than the copies on hold or on loan", {
          committed: 3,
        }),
    });
    renderApp("/manage/references/5/edit");
    await screen.findByRole("heading", { name: "Edit reference" });
    fill("Copies", "2");

    save();

    await waitFor(() => {
      expect(screen.getByLabelText("Copies")).toHaveAccessibleDescription(/lower than the copies on hold or on loan/);
    });
    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
    const sent = JSON.parse(patchCall?.[1]?.body as string) as Record<string, unknown>;
    expect(sent).toMatchObject({ copies: 2, retailPriceCents: 2000 });
    expect(sent).not.toHaveProperty("isbn");
  });

  it("shows Not found when the reference to edit does not exist", async () => {
    stubLibrarian({ "GET /references/5": () => errorResponse(404, "NOT_FOUND", "Reference not found") });
    renderApp("/manage/references/5/edit");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
  });
});
