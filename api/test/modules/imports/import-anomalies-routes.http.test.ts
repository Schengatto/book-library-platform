import { Types } from "mongoose";
import { startImportsHarness, type ImportsHarness } from "../../support/imports-harness";

describe("GET /imports/:runId/anomalies", () => {
  let harness: ImportsHarness;
  const lineOf = (anomaly: { line: number }) => anomaly.line;

  beforeAll(async () => {
    harness = await startImportsHarness();
  }, 120_000);

  beforeEach(async () => {
    await harness.clear();
  });

  afterAll(async () => {
    await harness.database.stop();
  });

  it("lists only the anomalies of the requested kind of the run, in the order they were recorded", async () => {
    const runId = await harness.insertRun(0);
    const otherRunId = await harness.insertRun(1);
    await harness.insertAnomalies(runId, "INVALID_ISBN", 3);
    await harness.insertAnomalies(runId, "EMPTY_TITLE", 2);
    await harness.insertAnomalies(otherRunId, "INVALID_ISBN", 4);

    const response = await harness.get(`/${runId.toHexString()}/anomalies?kind=INVALID_ISBN`, harness.librarianCookie);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.nextCursor).toBeNull();
    expect(response.body.items.map(lineOf)).toEqual([1, 2, 3]);
    expect(response.body.items[0]).toMatchObject({
      kind: "INVALID_ISBN",
      line: 1,
      rowId: "0",
      isbn: "isbn-0",
      detail: "detail 0",
    });
  });

  it("pages 50 anomalies at a time through the cursor", async () => {
    const runId = await harness.insertRun(0);
    await harness.insertAnomalies(runId, "INVALID_ISBN", 51);
    const path = `/${runId.toHexString()}/anomalies?kind=INVALID_ISBN`;

    const firstPage = await harness.get(path, harness.librarianCookie);
    const cursor = encodeURIComponent(firstPage.body.nextCursor);
    const secondPage = await harness.get(`${path}&cursor=${cursor}`, harness.librarianCookie);

    expect(firstPage.body.items).toHaveLength(50);
    expect(secondPage.body.items.map(lineOf)).toEqual([51]);
    expect(secondPage.body.nextCursor).toBeNull();
  });

  it("answers 404 NOT_FOUND for an unknown run", async () => {
    const unknownRunId = new Types.ObjectId().toHexString();

    const response = await harness.get(`/${unknownRunId}/anomalies?kind=INVALID_ISBN`, harness.librarianCookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it.each(["", "?kind=invalid_isbn", "?kind=INVALID_ISBN&cursor=bad", "?kind=INVALID_ISBN&page=2"])(
    "answers 400 VALIDATION_ERROR to the query %s",
    async (query) => {
      const runId = await harness.insertRun(0);

      const response = await harness.get(`/${runId.toHexString()}/anomalies${query}`, harness.librarianCookie);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    },
  );
});
