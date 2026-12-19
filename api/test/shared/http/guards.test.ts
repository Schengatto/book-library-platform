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

    const known = await request(app).post("/change").set("Origin", "http://localhost:8080").set("Cookie", "sid=member");
    const unknown = await request(app).post("/change").set("Origin", "http://localhost:8080").set("Cookie", "sid=other");
    const withoutCookie = await request(app).post("/change").set("Origin", "http://localhost:8080");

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

  it("lets a POST with the matching origin through", async () => {
    const response = await request(app).post("/change").set("Origin", "http://localhost:8080");

    expect(response.status).toBe(200);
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
});
