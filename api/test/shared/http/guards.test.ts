import express from "express";
import request from "supertest";
import type { CurrentUser } from "#src/shared/http/current-user";
import { authenticate } from "#src/shared/http/authenticate";
import { errorHandler } from "#src/shared/http/error-handler";
import { requireRole } from "#src/shared/http/require-role";
import { requireSameOrigin } from "#src/shared/http/require-same-origin";
import { createLogger } from "#src/shared/logging/logger";

const librarian: CurrentUser = { id: "1", email: "l@library.test", role: "LIBRARIAN", balanceCents: 0, commitments: 0 };
const member: CurrentUser = { ...librarian, id: "2", role: "MEMBER" };

function createGuardedApp(resolveSession: (token: string) => Promise<CurrentUser | null>) {
  const app = express();
  app.use(authenticate(resolveSession, "sid"));
  app.use(requireSameOrigin("http://localhost:8080"));
  app.get("/staff", requireRole("LIBRARIAN"), (_request, response) => {
    response.json({ ok: true });
  });
  app.post("/change", (request, response) => {
    response.json({ user: request.currentUser?.id ?? null });
  });
  app.use(errorHandler(createLogger("silent")));
  return app;
}

const usersByToken: Record<string, CurrentUser> = { librarian, member };
const allowedOrigin = "http://localhost:8080";
const postFrom = (app: express.Express, path: string) => request(app).post(path).set("Origin", allowedOrigin);
const resolveByToken = (token: string) => Promise.resolve(usersByToken[token] ?? null);

describe("requireRole", () => {
  const app = createGuardedApp(resolveByToken);

  it("answers 401 without a user", async () => {
    const response = await request(app).get("/staff");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("answers 403 FORBIDDEN for a member", async () => {
    const response = await request(app).get("/staff").set("Cookie", "sid=member");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("lets a librarian through", async () => {
    const response = await request(app).get("/staff").set("Cookie", "sid=librarian");

    expect(response.status).toBe(200);
  });
});

describe("authenticate", () => {
  it("attaches the user of a valid cookie and never answers by itself", async () => {
    const app = createGuardedApp(resolveByToken);

    const postChange = () => postFrom(app, "/change").set("Content-Type", "application/json");
    const known = await postChange().set("Cookie", "sid=member");
    const unknown = await postChange().set("Cookie", "sid=other");
    const withoutCookie = await postChange();

    expect(known.body).toEqual({ user: "2" });
    expect(unknown.body).toEqual({ user: null });
    expect(withoutCookie.body).toEqual({ user: null });
  });

  it("ignores a cookie with another name", async () => {
    const resolveSession = jest.fn(resolveByToken);
    const app = createGuardedApp(resolveSession);

    await request(app).get("/staff").set("Cookie", "other=librarian");

    expect(resolveSession).not.toHaveBeenCalled();
  });
});

describe("requireSameOrigin", () => {
  const app = createGuardedApp(resolveByToken);

  it("lets a safe method through without Origin", async () => {
    expect((await request(app).get("/staff").set("Cookie", "sid=librarian")).status).toBe(200);
  });

  it("lets a GET without Content-Type through", async () => {
    const response = await request(app).get("/staff").set("Cookie", "sid=librarian");

    expect(response.status).toBe(200);
  });

  it("lets a POST with the matching origin and application/json through, with or without a charset", async () => {
    for (const contentType of ["application/json", "application/json; charset=utf-8"]) {
      const response = await postFrom(app, "/change").set("Content-Type", contentType);

      expect(response.status).toBe(200);
    }
  });

  it("answers 415 for a POST with the matching origin and text/plain", async () => {
    const response = await postFrom(app, "/change").set("Content-Type", "text/plain").send("hello");

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("answers 415 for a POST with the matching origin and no Content-Type", async () => {
    const response = await postFrom(app, "/change");

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("checks the origin before the content type", async () => {
    const response = await request(app).post("/change").set("Origin", "https://evil.example").set("Content-Type", "text/plain");

    expect(response.status).toBe(403);
  });

  it("rejects a POST without Origin, with another origin, host or scheme", async () => {
    const attempts = [undefined, "https://evil.example", "http://localhost:8081", "https://localhost:8080", "null"];

    for (const origin of attempts) {
      const pending = request(app).post("/change");
      const response = await (origin === undefined ? pending : pending.set("Origin", origin));

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
    }
  });

  describe("with a media type exception for one route", () => {
    const exceptionApp = express();
    exceptionApp.use(requireSameOrigin(allowedOrigin, [{ method: "POST", path: "/upload", mediaType: "text/csv" }]));
    exceptionApp.post(["/upload", "/change"], (_request, response) => {
      response.json({ ok: true });
    });
    exceptionApp.use(errorHandler(createLogger("silent")));

    it("accepts the declared media type on that route, with or without a trailing slash", async () => {
      for (const path of ["/upload", "/upload/"]) {
        const response = await postFrom(exceptionApp, path).set("Content-Type", "text/csv; charset=utf-8").send("a,b");

        expect(response.status).toBe(200);
      }
    });

    it("refuses application/json on that route and text/csv on any other route", async () => {
      const jsonOnUpload = await postFrom(exceptionApp, "/upload").set("Content-Type", "application/json").send("{}");
      const csvOnChange = await postFrom(exceptionApp, "/change").set("Content-Type", "text/csv").send("a,b");

      expect([jsonOnUpload.status, csvOnChange.status]).toEqual([415, 415]);
      expect(jsonOnUpload.body.error.message).toBe("Content-Type must be text/csv");
    });
  });
});
