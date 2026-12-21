import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARIAN, MEMBER, errorResponse, expectPlainLogin, renderApp, sessionOf, stubApi } from "#src/test/render-app";

async function openDeleteDialog(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name: "Delete account" }));
  return screen.getByRole("dialog", { name: "Delete your account?" });
}

function countAccountReads(fetchMock: ReturnType<typeof stubApi>): number {
  return fetchMock.mock.calls.filter(([url, init]) => url.endsWith("/auth/me") && (init?.method ?? "GET") === "GET").length;
}

function confirmDeletion(dialog: HTMLElement, password: string): void {
  fireEvent.change(within(dialog).getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete my account" }));
}

describe("AccountPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("explains when the account can be deleted", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/account");

    expect(
      await screen.findByText("Possible only with no active holds or loans and a balance not below zero"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Change password")).not.toBeInTheDocument();
  });

  it("shows the email and the role of the member", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/account");

    expect(await screen.findByText("member@example.com")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
  });

  it("is not available to a librarian", async () => {
    stubApi(sessionOf(LIBRARIAN));
    renderApp("/account");

    expect(await screen.findByRole("heading", { name: "Not found" })).toBeInTheDocument();
  });

  it("warns that a positive balance is lost and the waitlist entries are removed", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/account");

    const dialog = await openDeleteDialog();

    expect(dialog).toHaveTextContent("A positive balance is lost and your waitlist entries are removed");
  });

  it("focuses the password, closes on Escape and gives the focus back to Delete account", async () => {
    stubApi(sessionOf(MEMBER));
    renderApp("/account");

    const dialog = await openDeleteDialog();
    expect(within(dialog).getByLabelText("Password")).toHaveFocus();
    fireEvent.keyDown(within(dialog).getByLabelText("Password"), { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete account" })).toHaveFocus();
  });

  it("explains a refusal next to the action and refreshes the account", async () => {
    const fetchMock = stubApi({
      ...sessionOf(MEMBER),
      "DELETE /account": () =>
        errorResponse(409, "NEGATIVE_BALANCE", "Settle the negative balance first", { amountToTopUpCents: 140 }),
    });
    renderApp("/account");
    const dialog = await openDeleteDialog();
    const accountReadsBefore = countAccountReads(fetchMock);

    confirmDeletion(dialog, "my-password");

    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    await waitFor(() => {
      expect(countAccountReads(fetchMock)).toBeGreaterThan(accountReadsBefore);
    });
  });

  it("logs out from the account page", async () => {
    stubApi({ ...sessionOf(MEMBER), "POST /auth/logout": () => new Response(null, { status: 204 }) });
    const { router } = renderApp("/account");

    fireEvent.click(await within(screen.getByRole("main")).findByRole("button", { name: "Log out" }));

    await expectPlainLogin(router);
  });

  it("stays on the dialog without logging out on WRONG_PASSWORD", async () => {
    stubApi({
      ...sessionOf(MEMBER),
      "DELETE /account": () => errorResponse(403, "WRONG_PASSWORD", "Wrong password"),
    });
    const { router, queryClient } = renderApp("/account");

    const dialog = await openDeleteDialog();
    confirmDeletion(dialog, "wrong-password");

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Wrong password");
    expect(within(dialog).getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).getByLabelText("Password")).toHaveAccessibleDescription("Wrong password");
    expect(router.state.location.pathname).toBe("/account");
    expect(queryClient.getQueryData(["me"])).toEqual(MEMBER);
  });

  it("sends the password, clears the cache and opens the login on success", async () => {
    const fetchMock = stubApi({
      ...sessionOf(MEMBER),
      "DELETE /account": () => new Response(null, { status: 204 }),
    });
    const { router, queryClient } = renderApp("/account");

    confirmDeletion(await openDeleteDialog(), "my-password");

    await expectPlainLogin(router);
    expect(queryClient.getQueryData(["me"])).toBeNull();
    expect(queryClient.getQueryCache().getAll().every((query) => query.queryKey[0] === "me")).toBe(true);
    const deleteCall = fetchMock.mock.calls.find(([, init]) => init?.method === "DELETE");
    expect(JSON.parse(deleteCall?.[1]?.body as string)).toEqual({ password: "my-password" });
  });
});
