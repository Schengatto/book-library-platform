import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";
import { expect, vi } from "vitest";
import { endSession, type CurrentUser } from "#src/api/auth";
import { appRoutes } from "#src/app/App";
import { createQueryClient } from "#src/app/query-client";

export interface StubbedRequest {
  method: string;
  url: URL;
  body: unknown;
}

export type StubbedHandler = (request: StubbedRequest) => Response | Promise<Response>;

export const MEMBER: CurrentUser = {
  id: "member-1",
  email: "member@example.com",
  role: "MEMBER",
  balanceCents: 400,
  commitments: 0,
};

export const LIBRARIAN: CurrentUser = { ...MEMBER, id: "librarian-1", email: "librarian@example.com", role: "LIBRARIAN" };

export function errorResponse(status: number, code: string, message: string, details: object = {}): Response {
  return Response.json({ error: { code, message, details } }, { status });
}

export function stubApi(handlers: Record<string, StubbedHandler>) {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input, "http://localhost");
    const method = init?.method ?? "GET";
    const handler = handlers[`${method} ${url.pathname.replace("/api/v1", "")}`];
    if (!handler) {
      return errorResponse(404, "NOT_FOUND", `No stub for ${method} ${url.pathname}`);
    }
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    return handler({ method, url, body });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function sessionOf(user: CurrentUser | null): Record<string, StubbedHandler> {
  return {
    "GET /auth/me": () => (user ? Response.json(user) : errorResponse(401, "UNAUTHENTICATED", "Authentication required")),
  };
}

export function renderApp(initialPath: string, routes: RouteObject[] = appRoutes) {
  const queryClient: QueryClient = createQueryClient({
    onUnauthenticated: () => {
      endSession(queryClient);
    },
  });
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...result, router, queryClient };
}

export async function expectPlainLogin(router: ReturnType<typeof renderApp>["router"]): Promise<void> {
  expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
  await waitFor(() => {
    expect(router.state.navigation.state).toBe("idle");
  });
  expect(`${router.state.location.pathname}${router.state.location.search}`).toBe("/login");
}
