import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARIAN, MEMBER, errorResponse, expectPlainLogin, renderApp, sessionOf, stubApi } from "#src/test/render-app";

describe("Layout navigation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("offers Catalogue, My loans, the balance, Account and Log out to a member", async () => {
    stubApi(sessionOf({ ...MEMBER, balanceCents: 700 }));
    renderApp("/nowhere");

    expect(await screen.findByRole("link", { name: "Catalogue" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My loans" })).toHaveAttribute("href", "/me/loans");
    expect(screen.getByRole("link", { name: "Wallet" })).toHaveAttribute("href", "/wallet");
    expect(screen.getByText("Balance €7.00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manage references" })).not.toBeInTheDocument();
  });

  it("offers Manage references instead of Account to a librarian", async () => {
    stubApi(sessionOf(LIBRARIAN));
    renderApp("/nowhere");

    expect(await screen.findByRole("link", { name: "Manage references" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Account" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "My loans" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Balance/)).not.toBeInTheDocument();
  });

  it("lists Catalogue, Manage references, Desk and History in order for a librarian", async () => {
    stubApi(sessionOf(LIBRARIAN));
    renderApp("/nowhere");

    await screen.findByRole("link", { name: "Desk" });

    const names = within(screen.getByRole("navigation")).getAllByRole("link").map((link) => link.textContent);
    expect(names).toEqual(["Catalogue", "Manage references", "Desk", "History", "Imports"]);
  });

  it("marks the link of the current page", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/me/loans");

    expect(await screen.findByRole("link", { name: "My loans" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Catalogue" })).not.toHaveAttribute("aria-current");
  });

  it("shows no navigation to a visitor", async () => {
    stubApi(sessionOf(null));
    renderApp("/nowhere");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Log out" })).not.toBeInTheDocument();
  });

  it("logs out through the API and lands on the login", async () => {
    const fetchMock = stubApi({
      ...sessionOf(MEMBER),
      "POST /auth/logout": () => new Response(null, { status: 204 }),
      "GET /health": () => Response.json({ status: "ok" }),
    });
    const { router } = renderApp("/");

    fireEvent.click(await screen.findByRole("button", { name: "Log out" }));

    await expectPlainLogin(router);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
  });

  it("clears the session and lands on the login when the logout request fails", async () => {
    stubApi({
      ...sessionOf(MEMBER),
      "POST /auth/logout": () => errorResponse(500, "INTERNAL_ERROR", "Something went wrong"),
    });
    const { router } = renderApp("/");

    fireEvent.click(await screen.findByRole("button", { name: "Log out" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/login");
    });
    expect(screen.queryByRole("button", { name: "Log out" })).not.toBeInTheDocument();
  });
});
