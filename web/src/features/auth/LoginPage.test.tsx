import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi } from "#src/test/render-app";

function submitCredentials(email: string, password: string): void {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Log in" }));
}

describe("LoginPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the INVALID_CREDENTIALS message on the form", async () => {
    stubApi({
      ...sessionOf(null),
      "POST /auth/login": () => errorResponse(401, "INVALID_CREDENTIALS", "Email or password is not correct"),
    });
    renderApp("/login");

    submitCredentials("member@example.com", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is not correct");
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
  });

  it("sends the credentials as JSON and navigates to the return path on success", async () => {
    const fetchMock = stubApi({
      ...sessionOf(null),
      "POST /auth/login": () => Response.json(MEMBER),
      "GET /health": () => Response.json({ status: "ok" }),
    });
    const { router } = renderApp("/login?returnTo=%2Freferences%2F7");

    submitCredentials("member@example.com", "secret");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/references/7");
    });
    const loginCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(loginCall?.[1]?.body as string)).toEqual({ email: "member@example.com", password: "secret" });
  });

  it("ignores an unsafe return path and lands on the catalogue", async () => {
    stubApi({
      ...sessionOf(null),
      "POST /auth/login": () => Response.json(MEMBER),
      "GET /health": () => Response.json({ status: "ok" }),
    });
    const { router } = renderApp("/login?returnTo=%2F%2Fevil.example");

    submitCredentials("member@example.com", "secret");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("links to the sign-up and the forgot password screens", async () => {
    stubApi(sessionOf(null));
    renderApp("/login");

    expect(await screen.findByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/forgot-password");
  });

  it("shows the library photo as decoration next to the brand", async () => {
    stubApi(sessionOf(null));
    const { container } = renderApp("/login");

    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    const photo = container.querySelector("img");
    expect(photo).toHaveAttribute("alt", "");
    expect(photo?.getAttribute("src")).toContain("library");
    expect(photo).toHaveAttribute("fetchpriority", "high");
    expect(screen.getByText("Book Library")).toBeInTheDocument();
    expect(screen.getByText("Royal Library of Belgium")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("reaches the forgot password link after the password field when tabbing", async () => {
    stubApi(sessionOf(null));
    renderApp("/login");

    const passwordField = await screen.findByLabelText("Password");
    const forgotLink = screen.getByRole("link", { name: "Forgot password?" });

    expect(passwordField.compareDocumentPosition(forgotLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("redirects away from the login page when a session already exists", async () => {
    stubApi({ ...sessionOf(MEMBER), "GET /health": () => Response.json({ status: "ok" }) });
    const { router } = renderApp("/login");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });
});
