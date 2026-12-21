import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { referencesKeys } from "#src/features/catalogue/references-api";
import { renderApp } from "#src/test/render-app";
import { borrowing, emptyBorrowings, stubLoans } from "./loans-test-helpers";

describe("HoldRow cancel refresh", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("marks the search results and the latest publications stale after a cancel", async () => {
    let cancelled = false;
    stubLoans(() => Response.json(emptyBorrowings({ holds: cancelled ? [] : [borrowing({})] })), {
      "POST /borrowings/b1/cancel": () => {
        cancelled = true;
        return Response.json(borrowing({ status: "CANCELLED" }));
      },
    });
    const { queryClient } = renderApp("/me/loans");
    const searchKey = [...referencesKeys.searches, "harry"];
    queryClient.setQueryData(searchKey, { items: [] });
    queryClient.setQueryData(referencesKeys.latest, { items: [] });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel hold on Goblet of Fire" }));

    expect(await screen.findByText("No holds or loans yet")).toBeInTheDocument();
    expect(queryClient.getQueryState(searchKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(referencesKeys.latest)?.isInvalidated).toBe(true);
  });
});
