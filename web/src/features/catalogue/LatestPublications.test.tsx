import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";
import { item, page } from "./reference-search-test-helpers";
import { referencesKeys } from "./references-api";

function latestCalls(fetchMock: ReturnType<typeof stubApi>): number {
  return fetchMock.mock.calls.filter(([input]) => new URL(input, "http://localhost").pathname.endsWith("/latest-publications"))
    .length;
}

function stubCatalogue(latest: StubbedHandler) {
  return stubApi({
    ...sessionOf(MEMBER),
    "GET /references/latest-publications": latest,
    "GET /references": () => page([item("9", "Searched Book")]),
  });
}

const SEARCH_DEBOUNCE_MS = 250;

async function typeTitleAndWaitForDebounce(value: string): Promise<void> {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
  });
}

describe("LatestPublications", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lists the latest publications with a link to each book", async () => {
    stubCatalogue(() => Response.json({ items: [item("1", "Newest Book", 0), item("2", "Older Book", 3)] }));
    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Latest publications" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Newest Book" })).toHaveAttribute("href", "/references/1");
    expect(screen.getByText("none free")).toBeInTheDocument();
    expect(screen.getByText("3 of 4 free")).toBeInTheDocument();
  });

  it("renders nothing when there are no publications", async () => {
    const fetchMock = stubCatalogue(() => Response.json({ items: [] }));
    renderApp("/");

    await waitFor(() => {
      expect(latestCalls(fetchMock)).toBe(1);
    });
    expect(screen.queryByRole("heading", { name: "Latest publications" })).not.toBeInTheDocument();
  });

  it("shows a non-blocking error while the search form keeps working", async () => {
    stubCatalogue(() => errorResponse(500, "INTERNAL_ERROR", "Boom"));
    renderApp("/");

    expect(await screen.findByText("The latest publications could not be loaded.")).toBeInTheDocument();
    await typeTitleAndWaitForDebounce("searched");

    expect(await screen.findByText("Searched Book")).toBeInTheDocument();
    expect(screen.queryByText("The latest publications could not be loaded.")).not.toBeInTheDocument();
  });

  it("is hidden and not requested when the URL already holds a search", async () => {
    const fetchMock = stubCatalogue(() => Response.json({ items: [item("1", "Newest Book")] }));
    renderApp("/?title=searched");

    expect(await screen.findByText("Searched Book")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Latest publications" })).not.toBeInTheDocument();
    expect(latestCalls(fetchMock)).toBe(0);
  });

  it("disappears when a search starts", async () => {
    stubCatalogue(() => Response.json({ items: [item("1", "Newest Book")] }));
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Latest publications" })).toBeInTheDocument();

    await typeTitleAndWaitForDebounce("searched");

    expect(await screen.findByText("Searched Book")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Latest publications" })).not.toBeInTheDocument();
  });

  it("refreshes the free copies when the reference searches are invalidated", async () => {
    let freeCopies = 0;
    const fetchMock = stubCatalogue(() => Response.json({ items: [item("1", "Newest Book", freeCopies)] }));
    const { queryClient } = renderApp("/");
    expect(await screen.findByText("none free")).toBeInTheDocument();

    freeCopies = 2;
    await queryClient.invalidateQueries({ queryKey: referencesKeys.searches });

    expect(await screen.findByText("2 of 4 free")).toBeInTheDocument();
    expect(latestCalls(fetchMock)).toBe(2);
  });
});
