import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARIAN, MEMBER, renderApp, sessionOf, stubApi } from "#src/test/render-app";

describe("role routes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("redirects a visitor to the login with the requested path", async () => {
    stubApi(sessionOf(null));
    const { router } = renderApp("/references/1");

    await waitFor(() => {
      expect(router.state.location.pathname + router.state.location.search).toBe("/login?returnTo=%2Freferences%2F1");
    });
  });

  it("shows Not found to a member on a librarian route", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/manage/references");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Manage references" })).not.toBeInTheDocument();
  });

  it("shows Not found to a librarian on the member loans route", async () => {
    stubApi(sessionOf(LIBRARIAN));
    renderApp("/me/loans");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "My loans" })).not.toBeInTheDocument();
  });

  it("shows the librarian page to a librarian", async () => {
    stubApi(sessionOf(LIBRARIAN));
    renderApp("/manage/references");

    expect(await screen.findByRole("heading", { name: "Manage references" })).toBeInTheDocument();
  });

  it("shows Not found inside the layout for an unknown path", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/nowhere");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
    expect(screen.getByText("Book Library")).toBeInTheDocument();
  });
});
