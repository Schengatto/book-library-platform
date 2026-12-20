import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";
import { walletPage } from "./wallet-test-helpers";

function requestsTo(fetchMock: ReturnType<typeof stubApi>, method: string, path: string): number {
  return fetchMock.mock.calls.filter(([url, init]) => url.endsWith(path) && (init?.method ?? "GET") === method).length;
}

function stubWalletScreen(overrides: Record<string, StubbedHandler> = {}) {
  return stubApi({
    ...sessionOf(MEMBER),
    "GET /me/wallet": () => Response.json(walletPage()),
    ...overrides,
  });
}

async function payAmount(amount: string): Promise<void> {
  fireEvent.change(await screen.findByLabelText("Top up (EUR)"), { target: { value: amount } });
  fireEvent.click(screen.getByRole("button", { name: "Pay" }));
}

describe("TopUpForm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the range error inline and sends nothing for an amount outside 1.00 to 500.00", async () => {
    const fetchMock = stubWalletScreen();
    renderApp("/wallet");

    await payAmount("0.99");

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter an amount between 1.00 and 500.00");
    expect(requestsTo(fetchMock, "POST", "/me/wallet/top-ups")).toBe(0);
  });

  it("creates the top-up, pays it with the mock provider and refreshes wallet and balance", async () => {
    const order: string[] = [];
    const fetchMock = stubWalletScreen({
      "POST /me/wallet/top-ups": ({ body }) => {
        order.push(`top-up ${JSON.stringify(body)}`);
        return Response.json({ paymentId: "pay_1", amountCents: 2000, status: "PENDING" }, { status: 201 });
      },
      "POST /mock-provider/pay/pay_1": () => {
        order.push("pay");
        return Response.json({ outcomes: ["APPLIED", "REPEATED"] });
      },
    });
    renderApp("/wallet");

    await payAmount("20.00");

    await waitFor(() => {
      expect(requestsTo(fetchMock, "GET", "/me/wallet")).toBe(2);
    });
    expect(order).toEqual(['top-up {"amountCents":2000}', "pay"]);
    expect(requestsTo(fetchMock, "GET", "/auth/me")).toBe(2);
  });

  it("shows the mapped message of a refused top-up", async () => {
    stubWalletScreen({
      "POST /me/wallet/top-ups": () => errorResponse(429, "RATE_LIMITED", "Slow down"),
    });
    renderApp("/wallet");

    await payAmount("20.00");

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts, retry later");
  });

  it("shows the message of a refused payment", async () => {
    stubWalletScreen({
      "POST /me/wallet/top-ups": () => Response.json({ paymentId: "pay_1", amountCents: 2000, status: "PENDING" }, { status: 201 }),
      "POST /mock-provider/pay/pay_1": () => errorResponse(404, "NOT_FOUND", "Payment not found"),
    });
    renderApp("/wallet");

    await payAmount("20.00");

    expect(await screen.findByRole("alert")).toHaveTextContent("Payment not found");
  });
});
