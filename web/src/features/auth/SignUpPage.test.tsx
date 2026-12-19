import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi } from "#src/test/render-app";

function submitSignUp(email: string, password: string): void {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
}

describe("SignUpPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the password rule hint", async () => {
    stubApi(sessionOf(null));
    renderApp("/signup");

    expect(await screen.findByLabelText("Password")).toHaveAccessibleDescription("At least 10 characters");
  });

  it("shows EMAIL_TAKEN on the email field", async () => {
    stubApi({
      ...sessionOf(null),
      "POST /auth/signup": () =>
        errorResponse(409, "EMAIL_TAKEN", "Email already registered", { field: "email" }),
    });
    renderApp("/signup");
    await screen.findByRole("heading", { name: "Sign up" });

    submitSignUp("member@example.com", "long-enough-secret");

    await waitFor(() => {
      expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Email already registered");
    });
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Email already registered");
  });

  it("starts the session and opens the catalogue on success", async () => {
    const fetchMock = stubApi({
      ...sessionOf(null),
      "POST /auth/signup": () => Response.json(MEMBER, { status: 201 }),
      "GET /health": () => Response.json({ status: "ok" }),
    });
    const { router, queryClient } = renderApp("/signup");
    await screen.findByRole("heading", { name: "Sign up" });

    submitSignUp("member@example.com", "long-enough-secret");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(queryClient.getQueryData(["me"])).toEqual(MEMBER);
    const signUpCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(signUpCall?.[1]?.body as string)).toEqual({
      email: "member@example.com",
      password: "long-enough-secret",
    });
  });
});
