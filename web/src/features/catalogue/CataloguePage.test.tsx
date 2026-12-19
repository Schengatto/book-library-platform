import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, renderApp, sessionOf, stubApi } from "#src/test/render-app";

describe("CataloguePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the heading and the API online status when health answers ok", async () => {
    stubApi({ ...sessionOf(MEMBER), "GET /health": () => Response.json({ status: "ok" }) });

    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Catalogue" })).toBeInTheDocument();
    expect(await screen.findByText("API online")).toBeInTheDocument();
  });

  it("shows API unavailable when the gateway answers 502 HTML", async () => {
    stubApi({
      ...sessionOf(MEMBER),
      "GET /health": () =>
        new Response("<html>Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
    });

    renderApp("/");

    expect(await screen.findByText("API unavailable")).toBeInTheDocument();
  });
});
