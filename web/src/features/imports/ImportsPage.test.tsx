import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callsTo } from "#src/test/api-calls";
import { errorResponse, LIBRARIAN, renderApp, sessionOf, stubApi } from "#src/test/render-app";
import type { CursorPage, ImportAnomaly, ImportRun } from "./imports-api";

function importRun(overrides: Partial<ImportRun>): ImportRun {
  return {
    id: "run-1",
    source: "seed",
    status: "COMPLETED",
    startedAt: "2026-12-20T20:20:11.120Z",
    finishedAt: "2026-12-20T20:21:02.874Z",
    recordsRead: 10000,
    inserted: 9998,
    existing: 0,
    skipped: 2,
    anomaliesByKind: { INVALID_ISBN: 1, DUPLICATE_IN_FILE: 1 },
    ...overrides,
  };
}

function anomaly(overrides: Partial<ImportAnomaly>): ImportAnomaly {
  return { id: "a1", kind: "INVALID_ISBN", line: 4521, rowId: "4520", isbn: "B00009ANY9", detail: null, ...overrides };
}

describe("Imports page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the runs with a running badge, the counters and a link to the run", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": () =>
        Response.json({
          items: [
            importRun({ id: "run-2", status: "RUNNING", finishedAt: null, recordsRead: 4210, anomaliesByKind: { INVALID_YEAR: 3 } }),
            importRun({ id: "run-1" }),
          ],
          nextCursor: null,
        } satisfies CursorPage<ImportRun>),
    });
    renderApp("/imports");

    expect(await screen.findByRole("table", { name: "Import runs" })).toBeInTheDocument();
    const runningRow = screen.getByRole("row", { name: /Running/ });
    const completedRow = screen.getByRole("row", { name: /Completed/ });
    expect(within(runningRow).getByText("4210")).toBeInTheDocument();
    expect(within(completedRow).getByRole("link", { name: "Open" })).toHaveAttribute("href", "/imports/run-1");
  });

  it("follows the next cursor on Load more and appends the runs", async () => {
    const fetchMock = stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": ({ url }) => {
        const page: CursorPage<ImportRun> =
          url.searchParams.get("cursor") === null
            ? { items: [importRun({ id: "run-2", source: "first page" })], nextCursor: "cursor-2" }
            : { items: [importRun({ id: "run-1", source: "second page" })], nextCursor: null };
        return Response.json(page);
      },
    });
    renderApp("/imports");

    await screen.findByText("first page");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText("second page")).toBeInTheDocument();
    expect(screen.getByText("first page")).toBeInTheDocument();
    const cursors = callsTo(fetchMock, "GET", "/imports").map(([input]) =>
      new URL(input, "http://localhost").searchParams.get("cursor"),
    );
    expect(cursors).toEqual([null, "cursor-2"]);
  });

});

describe("Import run page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the counters, one button per kind and the anomalies of the selected kind", async () => {
    const fetchMock = stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports/run-1": () => Response.json(importRun({})),
      "GET /imports/run-1/anomalies": ({ url }) => {
        const kind = url.searchParams.get("kind");
        const items =
          kind === "INVALID_ISBN"
            ? [anomaly({ id: "a1", detail: "Not an ISBN" })]
            : [anomaly({ id: "a2", kind: "DUPLICATE_IN_FILE", line: 6635, isbn: "002542730x", detail: "Seen at line 3739" })];
        return Response.json({ items, nextCursor: null } satisfies CursorPage<ImportAnomaly>);
      },
    });
    renderApp("/imports/run-1");

    expect(await screen.findByRole("button", { name: "Invalid ISBN 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Duplicate in file 1" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("10000")).toBeInTheDocument();
    expect(await screen.findByText("Not an ISBN")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Duplicate in file 1" }));

    expect(await screen.findByText("Seen at line 3739")).toBeInTheDocument();
    expect(screen.queryByText("Not an ISBN")).not.toBeInTheDocument();
    const kinds = callsTo(fetchMock, "GET", "/imports/run-1/anomalies").map(([input]) =>
      new URL(input, "http://localhost").searchParams.get("kind"),
    );
    expect(kinds).toEqual(["INVALID_ISBN", "DUPLICATE_IN_FILE"]);
  });

  it("says so when the run has no anomaly", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports/run-1": () => Response.json(importRun({ anomaliesByKind: {} })),
    });
    renderApp("/imports/run-1");

    expect(await screen.findByText("No anomaly recorded for this run")).toBeInTheDocument();
  });

  it("shows the error of a run that does not exist", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports/missing": () => errorResponse(404, "NOT_FOUND", "Import run not found"),
    });
    renderApp("/imports/missing");

    expect(await screen.findByRole("alert")).toHaveTextContent("Import run not found");
  });

  it("shows the error of the runs list and loads it again on Retry", async () => {
    let attempts = 0;
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": () => {
        attempts += 1;
        return attempts === 1
          ? errorResponse(500, "INTERNAL_ERROR", "Import runs are not available")
          : Response.json({ items: [importRun({ id: "run-1" })], nextCursor: null } satisfies CursorPage<ImportRun>);
      },
    });
    renderApp("/imports");

    expect(await screen.findByRole("alert")).toHaveTextContent("Import runs are not available");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByRole("table", { name: "Import runs" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
