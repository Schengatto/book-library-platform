import { MEMBER, sessionOf, stubApi, type StubbedRequest } from "#src/test/render-app";
import type { SearchItem, SearchPage } from "./references-api";

export function item(id: string, title: string, freeCopies = 2): SearchItem {
  return { id, isbn: `isbn-${id}`, title, author: "J. K. Rowling", year: 1999, copies: 4, freeCopies };
}

export function page(items: SearchItem[], nextCursor: string | null = null): Response {
  const body: SearchPage = { items, nextCursor };
  return Response.json(body);
}

export function searchCalls(fetchMock: ReturnType<typeof stubApi>): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(input, "http://localhost"))
    .filter((url) => url.pathname === "/api/v1/references");
}

export function stubSearch(handler: (request: StubbedRequest) => Response | Promise<Response>) {
  return stubApi({ ...sessionOf(MEMBER), "GET /references": handler });
}
