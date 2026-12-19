import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARIAN, MEMBER, errorResponse, renderApp, sessionOf, stubApi } from "#src/test/render-app";

describe("Layout navigation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("offers Catalogue and Log out to a member", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/nowhere");

    expect(await screen.findByRole("link", { name: "Catalogue" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Manage references" })).not.toBeInTheDocument();
  });

  it("also offers Manage references to a librarian", async () => {
    stubApi(sessionOf(LIBRARIAN));
    renderApp("/nowhere");

    expect(await screen.findByRole("link", { name: "Manage references" })).toBeInTheDocument();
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

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/login");
    });
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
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
