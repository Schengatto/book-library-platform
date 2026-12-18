import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "#src/app/App";

function renderApp() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("CataloguePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the heading and the API online status when health answers ok", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json({ status: "ok" }))));

    renderApp();

    expect(screen.getByRole("heading", { name: "Catalogue" })).toBeInTheDocument();
    expect(await screen.findByText("API online")).toBeInTheDocument();
  });

  it("shows API unavailable when the gateway answers 502 HTML", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response("<html>Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
        ),
      ),
    );

    renderApp();

    expect(await screen.findByText("API unavailable")).toBeInTheDocument();
  });
});
