import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callsTo } from "#src/test/api-calls";
import { errorResponse, LIBRARIAN, renderApp, sessionOf, stubApi } from "#src/test/render-app";

const EMPTY_RUNS = { items: [], nextCursor: null };

function pickFile(): File {
  const file = new File(["isbn,title\n"], "catalogue.csv", { type: "text/csv" });
  fireEvent.change(screen.getByLabelText("CSV file"), { target: { files: [file] } });
  return file;
}

describe("Import upload form", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the button disabled until a file is picked", async () => {
    stubApi({ ...sessionOf(LIBRARIAN), "GET /imports": () => Response.json(EMPTY_RUNS) });
    renderApp("/imports");

    expect(await screen.findByRole("button", { name: "Import" })).toBeDisabled();
    expect(screen.getByLabelText("CSV file")).toHaveAttribute("accept", ".csv,text/csv");
  });

  it("sends the file as text/csv and opens the run, waiting for the worker", async () => {
    const fetchMock = stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": () => Response.json(EMPTY_RUNS),
      "POST /imports": () => Response.json({ runId: "run-9" }, { status: 202 }),
      "GET /imports/run-9": () => errorResponse(404, "NOT_FOUND", "Import run not found"),
    });
    renderApp("/imports");
    await screen.findByRole("button", { name: "Import" });

    const file = pickFile();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByText("Waiting for the worker to start this import")).toBeInTheDocument();
    const init = callsTo(fetchMock, "POST", "/imports")[0]?.[1];
    expect(init?.body).toBe(file);
    expect(new Headers(init?.headers).get("Content-Type")).toBe("text/csv");
  });

  it("tells that an import is already running and links to it", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": () => Response.json(EMPTY_RUNS),
      "POST /imports": () =>
        errorResponse(409, "IMPORT_IN_PROGRESS", "An import is already running", { runId: "run-3" }),
    });
    renderApp("/imports");
    await screen.findByRole("button", { name: "Import" });

    pickFile();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("An import is already running");
    expect(screen.getByRole("link", { name: "Open the running import" })).toHaveAttribute("href", "/imports/run-3");
  });

  it.each([
    [413, "PAYLOAD_TOO_LARGE", "The file is too large, the limit is 5 MB"],
    [415, "UNSUPPORTED_MEDIA_TYPE", "The file must be a CSV file"],
  ])("explains a %i refusal", async (status, code, message) => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": () => Response.json(EMPTY_RUNS),
      "POST /imports": () => errorResponse(status, code, "refused"),
    });
    renderApp("/imports");
    await screen.findByRole("button", { name: "Import" });

    pickFile();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });
});
