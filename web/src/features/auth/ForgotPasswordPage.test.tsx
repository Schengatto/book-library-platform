import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi } from "#src/test/render-app";

async function requestReset(): Promise<void> {
  fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "someone@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
}

describe("ForgotPasswordPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["an accepted request", () => Response.json({}, { status: 202 })],
    ["a server error", () => errorResponse(500, "INTERNAL_ERROR", "Something went wrong")],
  ])("shows the same message after %s", async (_answer, handler) => {
    stubApi({ ...sessionOf(null), "POST /auth/password-reset/request": handler });
    renderApp("/forgot-password");

    await requestReset();

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("If an account exists, we sent you an email");
    });
  });

  it("leads a signed-in member back to the catalogue from the brand", async () => {
    stubApi({ ...sessionOf(MEMBER), "GET /health": () => Response.json({ status: "ok" }) });
    const { router } = renderApp("/forgot-password");

    fireEvent.click(await screen.findByRole("link", { name: /Book Library/ }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(await screen.findByText(/Type a title, an author or a year/)).toBeInTheDocument();
  });

  it("asks to retry later instead when rate limited", async () => {
    stubApi({
      ...sessionOf(null),
      "POST /auth/password-reset/request": () => errorResponse(429, "RATE_LIMITED", "Too many requests"),
    });
    renderApp("/forgot-password");

    await requestReset();

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Too many attempts, retry later");
    });
  });
});
