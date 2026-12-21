import request from "supertest";
import type { Access } from "#src/shared/http/route-set/access";
import { defineOperation } from "#src/shared/http/route-set/operation";
import { createRouteSet } from "#src/shared/http/route-set/route-set";
import { createRouteSetTestApp } from "./route-set-test-app";

const accesses: Access[] = ["public", "signed-in", "member", "librarian", "provider"];

function createAccessApp() {
  const routeSet = createRouteSet();
  for (const access of accesses) {
    const operation = defineOperation({
      method: "get",
      path: `/${access}`,
      summary: `Reach the ${access} route`,
      access,
      success: { status: 200, description: "Reached" },
      errorStatuses: [401, 403],
    });
    routeSet.route(operation, ({ currentUser }, _request, response) => {
      response.json({ userId: currentUser?.id ?? null });
    });
  }
  return createRouteSetTestApp(routeSet);
}

describe("route set access", () => {
  const app = createAccessApp();

  it.each(["signed-in", "member", "librarian"])("answers 401 UNAUTHENTICATED without session on %s", async (access) => {
    const response = await request(app).get(`/api/${access}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it.each([
    ["librarian", "MEMBER"],
    ["member", "LIBRARIAN"],
  ])("answers 403 FORBIDDEN on %s for a %s", async (access, role) => {
    const response = await request(app).get(`/api/${access}`).set("x-test-role", role);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it.each(["public", "provider"])("lets %s through without session", async (access) => {
    const response = await request(app).get(`/api/${access}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: null });
  });

  it.each([
    ["signed-in", "MEMBER", "2"],
    ["signed-in", "LIBRARIAN", "1"],
    ["member", "MEMBER", "2"],
    ["librarian", "LIBRARIAN", "1"],
  ])("lets %s through for a %s with the current user", async (access, role, userId) => {
    const response = await request(app).get(`/api/${access}`).set("x-test-role", role);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId });
  });
});
