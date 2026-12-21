import { Types } from "mongoose";
import { FIXTURE_NOW } from "../../support/circulation-fixtures";
import { MINUTE_MS, startImportsHarness, type ImportsHarness } from "../../support/imports-harness";

describe("imports routes", () => {
  let harness: ImportsHarness;
  const unknownRunId = new Types.ObjectId().toHexString();
  const routes = ["", `/${unknownRunId}`, `/${unknownRunId}/anomalies?kind=INVALID_ISBN`];

  beforeAll(async () => {
    harness = await startImportsHarness();
  }, 120_000);

  beforeEach(async () => {
    await harness.clear();
  });

  afterAll(async () => {
    await harness.database.stop();
  });

  describe.each(routes)("GET /imports%s", (path) => {
    it("answers 401 without a session cookie", async () => {
      const response = await harness.get(path);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    });

    it("answers 403 FORBIDDEN to a member", async () => {
      const response = await harness.get(path, harness.memberCookie);

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    });
  });

  describe("GET /imports", () => {
    it("lists the runs newest first with the counters and no-store caching", async () => {
      const finishedAt = new Date(FIXTURE_NOW.getTime() + MINUTE_MS);
      const oldestId = await harness.insertRun(0, { status: "COMPLETED", finishedAt });
      const newestId = await harness.insertRun(10);

      const response = await harness.get("", harness.librarianCookie);

      expect(response.status).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      expect(response.body.nextCursor).toBeNull();
      expect(response.body.items.map((run: { id: string }) => run.id)).toEqual([
        newestId.toHexString(),
        oldestId.toHexString(),
      ]);
      expect(response.body.items[0]).toEqual({
        id: newestId.toHexString(),
        source: "seed",
        status: "RUNNING",
        startedAt: new Date(FIXTURE_NOW.getTime() + 10 * MINUTE_MS).toISOString(),
        finishedAt: null,
        recordsRead: 10,
        inserted: 7,
        existing: 1,
        skipped: 2,
        anomaliesByKind: { INVALID_ISBN: 2 },
      });
      expect(response.body.items[1].finishedAt).toBe(finishedAt.toISOString());
    });

    it("pages 20 runs at a time through the cursor", async () => {
      for (let minute = 0; minute < 21; minute += 1) {
        await harness.insertRun(minute);
      }

      const firstPage = await harness.get("", harness.librarianCookie);
      const cursor = encodeURIComponent(firstPage.body.nextCursor);
      const secondPage = await harness.get(`?cursor=${cursor}`, harness.librarianCookie);

      expect(firstPage.body.items).toHaveLength(20);
      expect(firstPage.body.nextCursor).not.toBeNull();
      expect(secondPage.status).toBe(200);
      expect(secondPage.body.items).toHaveLength(1);
      expect(secondPage.body.items[0].startedAt).toBe(FIXTURE_NOW.toISOString());
      expect(secondPage.body.nextCursor).toBeNull();
    });

    it("keeps runs that start at the same instant across the page boundary", async () => {
      for (let run = 0; run < 21; run += 1) {
        await harness.insertRun(0);
      }

      const firstPage = await harness.get("", harness.librarianCookie);
      const cursor = encodeURIComponent(firstPage.body.nextCursor);
      const secondPage = await harness.get(`?cursor=${cursor}`, harness.librarianCookie);
      const ids = [...firstPage.body.items, ...secondPage.body.items].map((item: { id: string }) => item.id);

      expect(new Set(ids).size).toBe(21);
    });

    it.each(["?cursor=not-a-cursor", "?page=2"])("answers 400 VALIDATION_ERROR to the query %s", async (query) => {
      const response = await harness.get(query, harness.librarianCookie);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("GET /imports/:runId", () => {
    it("answers one run", async () => {
      const runId = await harness.insertRun(5, { status: "ABORTED" });

      const response = await harness.get(`/${runId.toHexString()}`, harness.librarianCookie);

      expect(response.status).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      expect(response.body).toMatchObject({ id: runId.toHexString(), status: "ABORTED", skipped: 2 });
    });

    it.each([unknownRunId, "not-an-id"])("answers 404 NOT_FOUND for the id %s", async (id) => {
      const response = await harness.get(`/${id}`, harness.librarianCookie);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    });
  });
});
