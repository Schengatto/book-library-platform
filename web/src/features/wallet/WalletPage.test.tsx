import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { walletKeys } from "#src/api/wallet";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi, type StubbedRequest } from "#src/test/render-app";
import { lateFeeGroupLine, transactionLine, walletPage } from "./wallet-test-helpers";

function stubWallet(walletHandler: (request: StubbedRequest) => Response) {
  return stubApi({ ...sessionOf(MEMBER), "GET /me/wallet": walletHandler });
}

function fixedPage(page: ReturnType<typeof walletPage>) {
  return () => Response.json(page);
}

describe("WalletPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the balance and a line for each cause", async () => {
    stubWallet(
      fixedPage(
        walletPage({
          balanceCents: 400,
          lines: [
            transactionLine({ id: "a", type: "HOLD_FEE", amountCents: -300, title: "Clara Callan", cause: { kind: "BORROWING", id: "b1" } }),
            transactionLine({ id: "b", type: "HOLD_FEE_REFUND", amountCents: 300, title: "Clara Callan", cause: { kind: "BORROWING", id: "b1" } }),
            transactionLine({ id: "c", type: "ACCOUNT_CLOSURE", amountCents: -50, cause: { kind: "USER", id: "u1" } }),
            transactionLine({ id: "d" }),
          ],
        }),
      ),
    );
    renderApp("/wallet");

    expect(await screen.findByRole("heading", { name: "Wallet" })).toBeInTheDocument();
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Hold fee");
    expect(rows[0]).toHaveTextContent("Clara Callan");
    expect(rows[0]).toHaveTextContent("-€3.00");
    expect(rows[1]).toHaveTextContent("Hold fee refund");
    expect(rows[1]).toHaveTextContent("+€3.00");
    expect(rows[2]).toHaveTextContent("Account closure");
    expect(rows[3]).toHaveTextContent("Top-up");
    expect(rows[3]).toHaveTextContent("payment pay_8f3c...");
    expect(rows[3]).toHaveTextContent("+€10.00");
    expect(rows[3]).toHaveTextContent("1 Dec 18:00");
    expect(screen.getAllByText("€4.00").length).toBeGreaterThan(0);
  });

  it("groups the late fees of a loan and expands them into daily rows with their own Load more", async () => {
    const rowRequests: (string | null)[] = [];
    stubWallet(({ url }) => {
      if (url.searchParams.get("lateFeesOf") === null) {
        return Response.json(walletPage({ lines: [lateFeeGroupLine()] }));
      }
      const cursor = url.searchParams.get("cursor");
      rowRequests.push(cursor);
      return cursor === null
        ? Response.json({
            rows: [{ id: "r2", amountCents: -20, day: "2026-12-17", createdAt: "2026-12-16T23:03:00.000Z" }],
            nextCursor: "next-rows",
          })
        : Response.json({
            rows: [{ id: "r1", amountCents: -20, day: "2026-12-16", createdAt: "2026-12-15T23:02:00.000Z" }],
            nextCursor: null,
          });
    });
    renderApp("/wallet");

    const group = await screen.findByRole("button", { name: /Late fees/ });
    expect(group).toHaveTextContent("Decision in Normandy, 15 days");
    expect(group).toHaveTextContent("-€3.00");
    expect(rowRequests).toEqual([]);

    fireEvent.click(group);
    expect(await screen.findByText("day 17 Dec")).toBeInTheDocument();
    expect(screen.queryByText("day 16 Dec")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("day 16 Dec")).toBeInTheDocument();
    expect(rowRequests).toEqual([null, "next-rows"]);
  });

  it("shows an alert when the next daily rows cannot be loaded", async () => {
    stubWallet(({ url }) => {
      if (url.searchParams.get("lateFeesOf") === null) {
        return Response.json(walletPage({ lines: [lateFeeGroupLine()] }));
      }
      return url.searchParams.get("cursor") === null
        ? Response.json({
            rows: [{ id: "r2", amountCents: -20, day: "2026-12-17", createdAt: "2026-12-16T23:03:00.000Z" }],
            nextCursor: "next-rows",
          })
        : errorResponse(500, "INTERNAL_ERROR", "Daily rows unavailable");
    });
    renderApp("/wallet");

    fireEvent.click(await screen.findByRole("button", { name: /Late fees/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Daily rows unavailable");
    expect(screen.getByText("day 17 Dec")).toBeInTheDocument();
  });

  it("loads the next page of lines with the cursor", async () => {
    stubWallet(({ url }) =>
      url.searchParams.get("cursor") === null
        ? Response.json(walletPage({ lines: [transactionLine({ id: "first" })], nextCursor: "page-2" }))
        : Response.json(
            walletPage({
              lines: [transactionLine({ id: "second", type: "ACCOUNT_CLOSURE", cause: { kind: "USER", id: "u1" } })],
            }),
          ),
    );
    renderApp("/wallet");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Account closure")).toBeInTheDocument();
    expect(screen.getByText("Top-up")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("keeps the lines on screen and shows an alert when a background refresh fails", async () => {
    let requests = 0;
    stubWallet(() => {
      requests += 1;
      return requests === 1
        ? Response.json(walletPage({ balanceCents: 400, lines: [transactionLine({ id: "kept" })] }))
        : errorResponse(500, "INTERNAL_ERROR", "Refresh unavailable");
    });
    const { queryClient } = renderApp("/wallet");
    await screen.findByText("Top-up");

    await act(() => queryClient.invalidateQueries({ queryKey: walletKeys.all }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Refresh unavailable");
    expect(screen.getByText("Top-up")).toBeInTheDocument();
  });

  it("keeps the lines on screen and shows an alert when the next page cannot be loaded", async () => {
    stubWallet(({ url }) =>
      url.searchParams.get("cursor") === null
        ? Response.json(walletPage({ lines: [transactionLine({ id: "first" })], nextCursor: "page-2" }))
        : errorResponse(500, "INTERNAL_ERROR", "Next page unavailable"),
    );
    renderApp("/wallet");

    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Next page unavailable");
    expect(screen.getByText("Top-up")).toBeInTheDocument();
  });

  it("says that holds are blocked while the balance is negative", async () => {
    stubWallet(fixedPage(walletPage({ balanceCents: -150 })));
    renderApp("/wallet");

    expect(await screen.findByText("Your balance is negative: holds are blocked until a top-up")).toBeInTheDocument();
    expect(screen.getAllByText("-€1.50").length).toBeGreaterThan(0);
  });

  it("does not show the negative-balance message when the balance is not negative", async () => {
    stubWallet(fixedPage(walletPage({ balanceCents: 0 })));
    renderApp("/wallet");

    await screen.findByRole("heading", { name: "Wallet" });
    expect(screen.queryByText(/balance is negative/)).not.toBeInTheDocument();
  });

  it("shows the error with a Retry when the wallet cannot be read", async () => {
    stubWallet(() => errorResponse(500, "INTERNAL_ERROR", "Something went wrong"));
    renderApp("/wallet");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
