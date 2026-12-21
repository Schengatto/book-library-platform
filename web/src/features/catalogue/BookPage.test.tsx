import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARIAN, MEMBER, errorResponse, renderApp, sessionOf, stubApi } from "#src/test/render-app";
import type { ReferenceDetail } from "./references-api";

const GOBLET: ReferenceDetail = {
  id: "2",
  isbn: "0439139600",
  title: "Harry Potter and the Goblet of Fire",
  author: "J. K. Rowling",
  year: 2000,
  publisher: "Scholastic",
  retailPriceCents: 2000,
  copies: 4,
  committed: 4,
  freeCopies: 0,
  myBorrowing: null,
  myWaitlist: null,
};

function stubCatalogue(user: typeof MEMBER) {
  return stubApi({
    ...sessionOf(user),
    "GET /references/2": () => Response.json(GOBLET),
    "GET /references/9": () => errorResponse(404, "NOT_FOUND", "Reference not found"),
    "GET /references": () => Response.json({ items: [GOBLET], nextCursor: null }),
  });
}

describe("BookPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the details and the availability", async () => {
    stubCatalogue(MEMBER);
    renderApp("/references/2");

    expect(await screen.findByRole("heading", { name: GOBLET.title })).toBeInTheDocument();
    expect(screen.getByText("Scholastic")).toBeInTheDocument();
    expect(screen.getByText("ISBN").nextElementSibling).toHaveTextContent("0439139600");
    expect(screen.getByText("Published").nextElementSibling).toHaveTextContent("2000");
    expect(screen.getByText("Availability").nextElementSibling).toHaveTextContent("0 of 4 copies free");
  });

  it("leaves out the year and the publisher when they are unknown", async () => {
    stubApi({
      ...sessionOf(MEMBER),
      "GET /references/2": () => Response.json({ ...GOBLET, year: null, publisher: null }),
    });
    renderApp("/references/2");

    expect(await screen.findByText("ISBN")).toBeInTheDocument();
    expect(screen.queryByText("Published")).not.toBeInTheDocument();
    expect(screen.queryByText("Publisher")).not.toBeInTheDocument();
  });

  it("offers the member actions to a member and Edit to a librarian", async () => {
    stubCatalogue(MEMBER);
    const { unmount } = renderApp("/references/2");

    expect(await screen.findByRole("button", { name: "Join waitlist" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
    unmount();

    stubCatalogue(LIBRARIAN);
    renderApp("/references/2");

    expect(await screen.findByRole("link", { name: "Edit" })).toHaveAttribute("href", "/manage/references/2/edit");
    expect(screen.queryByRole("button", { name: /Hold|waitlist/ })).not.toBeInTheDocument();
  });

  it("goes back to the results with the search kept", async () => {
    stubCatalogue(MEMBER);
    const { router } = renderApp("/?title=potter");

    fireEvent.click(await screen.findByRole("link", { name: GOBLET.title }));
    await screen.findByText("0 of 4 copies free");
    fireEvent.click(screen.getByRole("link", { name: "Back to results" }));

    await waitFor(() => {
      expect(router.state.location.pathname + router.state.location.search).toBe("/?title=potter");
    });
    expect(await screen.findByLabelText("Title")).toHaveValue("potter");
  });

  it("shows Not found for an unknown reference", async () => {
    stubCatalogue(MEMBER);
    renderApp("/references/9");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
  });
});
