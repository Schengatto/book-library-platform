import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callsTo } from "#src/test/api-calls";
import { errorResponse, LIBRARIAN, renderApp, sessionOf, stubApi } from "#src/test/render-app";

const EMPTY_RUNS = { items: [], nextCursor: null };

const FIVE_MEGABYTES = 5 * 1024 * 1024;

function pickFile(file = new File(["isbn,title\n"], "catalogue.csv", { type: "text/csv" })): File {
  fireEvent.change(screen.getByLabelText("CSV file"), { target: { files: [file] } });
  return file;
}

function fileOfSize(name: string, size: number): File {
  return new File([new Uint8Array(size)], name, { type: "text/csv" });
}

async function renderUploadForm() {
  const fetchMock = stubApi({
    ...sessionOf(LIBRARIAN),
    "GET /imports": () => Response.json(EMPTY_RUNS),
    "POST /imports": () => Response.json({ runId: "run-9" }, { status: 202 }),
    "GET /imports/run-9": () => errorResponse(404, "NOT_FOUND", "Import run not found"),
  });
  renderApp("/imports");
  await screen.findByRole("button", { name: "Import" });
  return fetchMock;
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

  it("shows No file chosen before the choice and the file name after it", async () => {
    stubApi({ ...sessionOf(LIBRARIAN), "GET /imports": () => Response.json(EMPTY_RUNS) });
    renderApp("/imports");

    expect(await screen.findByText("No file chosen")).toBeInTheDocument();
    pickFile();

    expect(screen.getByText("catalogue.csv")).toBeInTheDocument();
    expect(screen.queryByText("No file chosen")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import" })).toBeEnabled();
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

  it("refuses a file over 5 MB without sending it", async () => {
    const fetchMock = await renderUploadForm();

    pickFile(fileOfSize("big.csv", FIVE_MEGABYTES + 1));

    expect(screen.getByRole("alert")).toHaveTextContent("The file is too large, the limit is 5 MB");
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    expect(callsTo(fetchMock, "POST", "/imports")).toHaveLength(0);
  });

  it("refuses a file that is not a .csv without sending it", async () => {
    const fetchMock = await renderUploadForm();

    pickFile(new File(["isbn,title\n"], "catalogue.txt", { type: "text/plain" }));

    expect(screen.getByRole("alert")).toHaveTextContent("The file must be a CSV file");
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    expect(callsTo(fetchMock, "POST", "/imports")).toHaveLength(0);
  });

  it("accepts a file of exactly 5 MB", async () => {
    const fetchMock = await renderUploadForm();

    pickFile(fileOfSize("limit.CSV", FIVE_MEGABYTES));
    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(await screen.findByText("Waiting for the worker to start this import")).toBeInTheDocument();
    expect(callsTo(fetchMock, "POST", "/imports")).toHaveLength(1);
  });

  it("clears the previous refusal when a new file is chosen", async () => {
    await renderUploadForm();
    pickFile(new File(["x"], "catalogue.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    pickFile();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import" })).toBeEnabled();
  });

  it("clears a server error when a new file is chosen and empties the input after the failure", async () => {
    stubApi({
      ...sessionOf(LIBRARIAN),
      "GET /imports": () => Response.json(EMPTY_RUNS),
      "POST /imports": () => errorResponse(413, "PAYLOAD_TOO_LARGE", "refused"),
    });
    renderApp("/imports");
    await screen.findByRole("button", { name: "Import" });
    pickFile();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByRole("alert");

    expect(screen.getByLabelText("CSV file")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();

    pickFile();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
