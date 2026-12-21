import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { RouteObject } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { MEMBER, renderApp, sessionOf, stubApi } from "#src/test/render-app";
import { Layout } from "./Layout";

const renderFailure = { shouldThrow: true };

function FlakyPage() {
  if (renderFailure.shouldThrow) {
    throw new Error("missing field");
  }
  return <p>Page content</p>;
}

const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { index: true, element: <p>Catalogue content</p> },
      { path: "flaky", element: <FlakyPage /> },
    ],
  },
];

describe("RouteErrorBoundary", () => {
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    renderFailure.shouldThrow = true;
    consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    stubApi(sessionOf(MEMBER));
  });

  afterEach(() => {
    consoleError.mockRestore();
    vi.unstubAllGlobals();
  });

  it("shows the fallback and keeps the header and navigation when a page throws while rendering", async () => {
    renderApp("/flaky", routes);

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(await screen.findByRole("link", { name: "My loans" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the catalogue" })).toHaveAttribute("href", "/");
    expect(screen.queryByText("Page content")).not.toBeInTheDocument();
  });

  it("logs the render error once", async () => {
    renderApp("/flaky", routes);
    await screen.findByRole("alert");

    const boundaryLogs = consoleError.mock.calls.filter(([message]) => message === "Route render failed");
    expect(boundaryLogs).toHaveLength(1);
  });

  it("renders the page again on Try again once the cause is gone", async () => {
    renderApp("/flaky", routes);
    await screen.findByRole("alert");
    renderFailure.shouldThrow = false;

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Page content")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the fallback when the cause is still there on Try again", async () => {
    renderApp("/flaky", routes);
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("clears the fallback when the visitor navigates away", async () => {
    const { router } = renderApp("/flaky", routes);
    await screen.findByRole("alert");

    await act(async () => {
      await router.navigate("/");
    });

    await waitFor(() => {
      expect(screen.getByText("Catalogue content")).toBeInTheDocument();
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
