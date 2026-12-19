import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi } from "#src/test/render-app";

const RESET_PATH = "/reset-password#token=abc";

async function submitPasswords(password: string, repeatedPassword: string): Promise<void> {
  fireEvent.change(await screen.findByLabelText("New password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Repeat new password"), { target: { value: repeatedPassword } });
  fireEvent.click(screen.getByRole("button", { name: "Set new password" }));
}

describe("ResetPasswordPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("removes the token from the address bar on load", async () => {
    stubApi(sessionOf(null));
    const { router } = renderApp(RESET_PATH);

    await waitFor(() => {
      expect(router.state.location.hash).toBe("");
    });
    expect(router.state.location.pathname).toBe("/reset-password");
    expect(screen.getByLabelText("New password")).toBeInTheDocument();
  });

  it("blocks the submit when the two passwords differ", async () => {
    const fetchMock = stubApi(sessionOf(null));
    renderApp(RESET_PATH);

    await submitPasswords("long-enough-secret", "another-long-secret");

    const repeatedField = screen.getByLabelText("Repeat new password");
    await waitFor(() => {
      expect(repeatedField).toHaveAccessibleDescription("The two passwords do not match");
    });
    expect(repeatedField).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("says the link expired or was already used on RESET_LINK_INVALID", async () => {
    stubApi({
      ...sessionOf(null),
      "POST /auth/password-reset/confirm": () => errorResponse(409, "RESET_LINK_INVALID", "Reset link is invalid"),
    });
    renderApp(RESET_PATH);

    await submitPasswords("long-enough-secret", "long-enough-secret");

    expect(await screen.findByRole("alert")).toHaveTextContent("Link expired or already used");
    expect(screen.getByRole("link", { name: "Ask for a new link" })).toHaveAttribute("href", "/forgot-password");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("says the link is unusable when it carries no token", async () => {
    stubApi(sessionOf(null));
    renderApp("/reset-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Link expired or already used");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("sends the token with the new password, ends the session and opens the login on success", async () => {
    const fetchMock = stubApi({
      ...sessionOf(MEMBER),
      "POST /auth/password-reset/confirm": () => new Response(null, { status: 204 }),
    });
    const { router, queryClient } = renderApp(RESET_PATH);

    await submitPasswords("long-enough-secret", "long-enough-secret");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/login");
    });
    expect(queryClient.getQueryData(["me"])).toBeNull();
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
    const confirmCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(confirmCall?.[1]?.body as string)).toEqual({ token: "abc", password: "long-enough-secret" });
  });
});
