import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi, type StubbedRequest } from "#src/test/render-app";
import type { SearchItem, SearchPage } from "./references-api";

function item(id: string, title: string, freeCopies = 2): SearchItem {
  return { id, isbn: `isbn-${id}`, title, author: "J. K. Rowling", year: 1999, copies: 4, freeCopies };
}

function page(items: SearchItem[], nextCursor: string | null = null): Response {
  const body: SearchPage = { items, nextCursor };
  return Response.json(body);
}

function searchCalls(fetchMock: ReturnType<typeof stubApi>): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(input, "http://localhost"))
    .filter((url) => url.pathname === "/api/v1/references");
}

function typeInto(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function stubSearch(handler: (request: StubbedRequest) => Response | Promise<Response>) {
  return stubApi({ ...sessionOf(MEMBER), "GET /references": handler });
}

describe("ReferenceSearch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for a filter and sends no request while the filters are empty", async () => {
    const fetchMock = stubSearch(() => page([]));
    renderApp("/");

    expect(await screen.findByText(/Type a title, an author or a year/)).toBeInTheDocument();
    expect(searchCalls(fetchMock)).toHaveLength(0);
  });

  it("restores the filters from the URL and searches with them", async () => {
    const fetchMock = stubSearch(() => page([item("1", "Harry Potter")]));
    renderApp("/?title=potter&author=rowl&yearFrom=1990&yearTo=2005");

    expect(await screen.findByText("Harry Potter")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("potter");
    expect(screen.getByLabelText("Year to")).toHaveValue("2005");
    expect(searchCalls(fetchMock)[0]?.search).toBe("?title=potter&author=rowl&yearFrom=1990&yearTo=2005");
  });

  it("sends one request after the pause and keeps the filters in the URL", async () => {
    const fetchMock = stubSearch(() => page([item("1", "Harry Potter")]));
    const { router } = renderApp("/");
    await screen.findByText(/Type a title/);

    for (const text of ["p", "po", "pot", "pott", "potte", "potter"]) {
      typeInto("Title", text);
    }

    expect(searchCalls(fetchMock)).toHaveLength(0);
    expect(await screen.findByText("Harry Potter")).toBeInTheDocument();
    expect(searchCalls(fetchMock)).toHaveLength(1);
    expect(searchCalls(fetchMock)[0]?.searchParams.get("title")).toBe("potter");
    await waitFor(() => {
      expect(router.state.location.search).toBe("?title=potter");
    });
  });

  it("shows availability and links each row to its book page", async () => {
    stubSearch(() => page([item("1", "Chamber of Secrets", 2), item("2", "Goblet of Fire", 0)]));
    renderApp("/?title=harry");

    expect(await screen.findByText("2 of 4 free")).toBeInTheDocument();
    expect(screen.getByText("none free")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Goblet of Fire" })).toHaveAttribute("href", "/references/2");
  });

  it("shows No results when nothing matches", async () => {
    stubSearch(() => page([]));
    renderApp("/?title=zzz");

    expect(await screen.findByText("No results")).toBeInTheDocument();
  });

  it("shows an error with Retry that searches again", async () => {
    let attempts = 0;
    stubSearch(() => {
      attempts += 1;
      return attempts === 1 ? errorResponse(500, "INTERNAL_ERROR", "Internal server error") : page([item("1", "Harry Potter")]);
    });
    renderApp("/?title=potter");

    expect(await screen.findByRole("alert")).toHaveTextContent("Internal server error");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Harry Potter")).toBeInTheDocument();
  });

  it("shows REFINE_SEARCH as a hint and not as an error", async () => {
    stubSearch(() => errorResponse(422, "REFINE_SEARCH", "Refine the search with a longer word or a year"));
    renderApp("/?title=a");

    expect(await screen.findByText("Refine the search with a longer word or a year")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("appends the next page on Load more and never repeats an id", async () => {
    const fetchMock = stubSearch(({ url }) =>
      url.searchParams.get("cursor") === "next-1"
        ? page([item("2", "Goblet of Fire"), item("3", "Order of the Phoenix")])
        : page([item("1", "Chamber of Secrets"), item("2", "Goblet of Fire")], "next-1"),
    );
    renderApp("/?title=harry");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Order of the Phoenix")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Goblet of Fire" })).toHaveLength(1);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(searchCalls(fetchMock)[1]?.searchParams.get("cursor")).toBe("next-1");
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("never lets a slow older answer replace the newer one", async () => {
    const answers = new Map<string, (response: Response) => void>();
    stubSearch(
      ({ url }) =>
        new Promise<Response>((resolve) => {
          answers.set(url.searchParams.get("title") ?? "", resolve);
        }),
    );
    renderApp("/");
    await screen.findByText(/Type a title/);

    typeInto("Title", "pot");
    await waitFor(() => {
      expect(answers.has("pot")).toBe(true);
    });
    typeInto("Title", "potter");
    await waitFor(() => {
      expect(answers.has("potter")).toBe(true);
    });
    answers.get("potter")?.(page([item("1", "Potter answer")]));
    expect(await screen.findByText("Potter answer")).toBeInTheDocument();
    answers.get("pot")?.(page([item("2", "Pot answer")]));

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByText("Potter answer")).toBeInTheDocument();
    expect(screen.queryByText("Pot answer")).not.toBeInTheDocument();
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
