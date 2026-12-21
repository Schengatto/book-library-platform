import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { referencesKeys, type ReferenceDetail } from "#src/features/catalogue/references-api";
import { borrowingsKeys } from "#src/features/circulation/circulation-api";
import { MEMBER, errorResponse, renderApp, sessionOf, stubApi, type StubbedHandler } from "#src/test/render-app";

const FULL_BOOK: ReferenceDetail = {
  id: "2",
  isbn: "0439139600",
  title: "Harry Potter and the Goblet of Fire",
  author: "J. K. Rowling",
  year: 2000,
  publisher: "Scholastic",
  retailPriceCents: 2000,
  copies: 4,
  committed: 4,
  freeCopies: 0,
  myBorrowing: null,
  myWaitlist: null,
};

const WAITING_AT_THREE = { ...FULL_BOOK, myWaitlist: { position: 3 } };

function countCalls(fetchMock: ReturnType<typeof stubApi>, method: string, path: string) {
  return fetchMock.mock.calls.filter(([input, init]) => {
    return (init?.method ?? "GET") === method && new URL(input, "http://localhost").pathname === `/api/v1${path}`;
  });
}

function stubBook(book: ReferenceDetail, extra: Record<string, StubbedHandler> = {}, user = MEMBER) {
  return stubApi({ ...sessionOf(user), "GET /references/2": () => Response.json(book), ...extra });
}

describe("WaitlistAction", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("offers Join waitlist with the automatic charge note when no copy is free", async () => {
    stubBook(FULL_BOOK);
    renderApp("/references/2");

    const button = await screen.findByRole("button", { name: "Join waitlist" });

    expect(button).toBeEnabled();
    expect(button).toHaveAccessibleDescription("€3.00 will be charged automatically when a copy is assigned");
    expect(screen.queryByRole("button", { name: "Leave" })).not.toBeInTheDocument();
  });

  it("offers nothing when a copy is free and the member is not waiting", async () => {
    stubBook({ ...FULL_BOOK, freeCopies: 2 });
    renderApp("/references/2");

    await screen.findByText("Availability: 2 of 4 copies free");

    expect(screen.queryByRole("button", { name: "Join waitlist" })).not.toBeInTheDocument();
  });

  it("joins with an empty body and shows the position from the refetched reference", async () => {
    let joined = false;
    const fetchMock = stubBook(FULL_BOOK, {
      "GET /references/2": () => Response.json(joined ? { ...FULL_BOOK, myWaitlist: { position: 1 } } : FULL_BOOK),
      "POST /references/2/waitlist": () => {
        joined = true;
        return Response.json({}, { status: 201 });
      },
    });
    renderApp("/references/2");

    fireEvent.click(await screen.findByRole("button", { name: "Join waitlist" }));

    expect(await screen.findByText("You are 1st on the waitlist")).toBeInTheDocument();
    expect(countCalls(fetchMock, "POST", "/references/2/waitlist")[0]?.[1]?.body).toBe("{}");
    expect(screen.queryByRole("button", { name: "Join waitlist" })).not.toBeInTheDocument();
  });

  it("shows the position and Leave when the member is waiting", async () => {
    stubBook(WAITING_AT_THREE);
    renderApp("/references/2");

    expect(await screen.findByText("You are 3rd on the waitlist")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Join waitlist" })).not.toBeInTheDocument();
  });

  it("leaves with a JSON content type and invalidates the reference, the searches and the borrowings", async () => {
    let left = false;
    const fetchMock = stubBook(WAITING_AT_THREE, {
      "GET /references/2": () => Response.json(left ? FULL_BOOK : WAITING_AT_THREE),
      "DELETE /references/2/waitlist": () => {
        left = true;
        return new Response(null, { status: 204 });
      },
    });
    const { queryClient } = renderApp("/references/2");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    fireEvent.click(await screen.findByRole("button", { name: "Leave" }));

    expect(await screen.findByRole("button", { name: "Join waitlist" })).toBeInTheDocument();
    const [, init] = countCalls(fetchMock, "DELETE", "/references/2/waitlist")[0] ?? [];
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referencesKeys.detail("2") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: referencesKeys.searches });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: borrowingsKeys.all });
  });

  it("disables Join waitlist with the reason when the member already has the book", async () => {
    stubBook({ ...FULL_BOOK, myBorrowing: { id: "b1", status: "ON_LOAN", holdExpiresAt: "2026-01-05T22:30:00.000Z", dueDate: "2026-02-01" } });
    renderApp("/references/2");

    const button = await screen.findByRole("button", { name: "Join waitlist" });

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/^You already have this book/);
  });

  it("keeps Join waitlist enabled for a member at 3 commitments", async () => {
    stubBook(FULL_BOOK, {}, { ...MEMBER, commitments: 3 });
    renderApp("/references/2");

    expect(await screen.findByRole("button", { name: "Join waitlist" })).toBeEnabled();
  });

  it("shows the message of COPY_AVAILABLE, refetches the reference and shows Hold", async () => {
    let copyFreed = false;
    const fetchMock = stubBook(FULL_BOOK, {
      "GET /references/2": () => Response.json(copyFreed ? { ...FULL_BOOK, freeCopies: 1 } : FULL_BOOK),
      "POST /references/2/waitlist": () => {
        copyFreed = true;
        return errorResponse(409, "COPY_AVAILABLE", "A copy is available, place a hold instead");
      },
    });
    renderApp("/references/2");

    fireEvent.click(await screen.findByRole("button", { name: "Join waitlist" }));

    expect(await screen.findByText("A copy is available, place a hold instead")).toBeInTheDocument();
    await waitFor(() => {
      expect(countCalls(fetchMock, "GET", "/references/2")).toHaveLength(2);
    });
    expect(await screen.findByRole("button", { name: "Hold (€3.00)" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join waitlist" })).not.toBeInTheDocument();
  });

  it("shows the message of ALREADY_WAITING", async () => {
    stubBook(FULL_BOOK, {
      "POST /references/2/waitlist": () => errorResponse(409, "ALREADY_WAITING", "raw server text"),
    });
    renderApp("/references/2");

    fireEvent.click(await screen.findByRole("button", { name: "Join waitlist" }));

    expect(await screen.findByText("You are already on this waitlist")).toBeInTheDocument();
  });

  it("clears the error of a failed join once a later leave succeeds", async () => {
    let waiting = false;
    stubBook(FULL_BOOK, {
      "GET /references/2": () => Response.json(waiting ? WAITING_AT_THREE : FULL_BOOK),
      "POST /references/2/waitlist": () => {
        waiting = true;
        return errorResponse(409, "ALREADY_WAITING", "raw server text");
      },
      "DELETE /references/2/waitlist": () => {
        waiting = false;
        return new Response(null, { status: 204 });
      },
    });
    renderApp("/references/2");

    fireEvent.click(await screen.findByRole("button", { name: "Join waitlist" }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave" }));

    expect(await screen.findByRole("button", { name: "Join waitlist" })).toBeInTheDocument();
    expect(screen.queryByText("You are already on this waitlist")).not.toBeInTheDocument();
  });

  it("clears the message of COPY_AVAILABLE once the member places the hold", async () => {
    let copyFreed = false;
    let held = false;
    const heldBorrowing = { id: "b1", status: "HELD" as const, holdExpiresAt: "2026-01-05T22:30:00.000Z", dueDate: null };
    stubBook(FULL_BOOK, {
      "GET /references/2": () => {
        if (held) {
          return Response.json({ ...FULL_BOOK, myBorrowing: heldBorrowing });
        }
        return Response.json(copyFreed ? { ...FULL_BOOK, freeCopies: 1 } : FULL_BOOK);
      },
      "POST /references/2/waitlist": () => {
        copyFreed = true;
        return errorResponse(409, "COPY_AVAILABLE", "A copy is available, place a hold instead");
      },
      "POST /references/2/holds": () => {
        held = true;
        return Response.json({ id: "b1" }, { status: 201 });
      },
    });
    renderApp("/references/2");

    fireEvent.click(await screen.findByRole("button", { name: "Join waitlist" }));
    fireEvent.click(await screen.findByRole("button", { name: "Hold (€3.00)" }));

    expect(await screen.findByText("On hold for you until 5 Jan 23:30")).toBeInTheDocument();
    expect(screen.queryByText("A copy is available, place a hold instead")).not.toBeInTheDocument();
  });
});
