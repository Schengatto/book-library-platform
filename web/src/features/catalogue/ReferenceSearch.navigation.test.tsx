import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorResponse, renderApp } from "#src/test/render-app";
import { item, page, searchCalls, stubSearch } from "./reference-search-test-helpers";

describe("ReferenceSearch navigation and validation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears the field and keeps the URL empty when the catalogue link is clicked on a search", async () => {
    const fetchMock = stubSearch(() => page([item("1", "Harry Potter")]));
    const { router } = renderApp("/?title=potter");
    expect(await screen.findByText("Harry Potter")).toBeInTheDocument();
    const searchesBeforeClick = searchCalls(fetchMock).length;
    const visitedSearches: string[] = [];
    router.subscribe((state) => visitedSearches.push(state.location.search));

    fireEvent.click(screen.getByRole("link", { name: "Catalogue" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Title")).toHaveValue("");
    });
    expect(await screen.findByText(/Type a title/)).toBeInTheDocument();
    await act(async () => {
      await Promise.resolve();
    });
    expect(visitedSearches.length).toBeGreaterThan(0);
    expect(visitedSearches.every((search) => search === "")).toBe(true);
    expect(router.state.location.search).toBe("");
    expect(searchCalls(fetchMock)).toHaveLength(searchesBeforeClick);
  });

  it("shows a hint and sends no request when the first year is after the last year", async () => {
    const fetchMock = stubSearch(() => page([item("1", "Harry Potter")]));
    renderApp("/?yearFrom=2005&yearTo=1990");

    expect(await screen.findByText("The first year must not be after the last year.")).toBeInTheDocument();
    expect(searchCalls(fetchMock)).toHaveLength(0);
  });

  it("shows VALIDATION_ERROR as a hint without Retry", async () => {
    stubSearch(() => errorResponse(400, "VALIDATION_ERROR", "Validation failed"));
    renderApp("/?title=potter");

    expect(await screen.findByText("Check the search filters.")).toBeInTheDocument();
    expect(screen.queryByText("Validation failed")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });
});
