import express from "express";
import request from "supertest";
import { defineOperation } from "#src/shared/http/route-set/operation";
import { createRouteSet, mountRouteSet } from "#src/shared/http/route-set/route-set";
import { objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";
import { createRouteSetTestApp } from "./route-set-test-app";

const listOperation = defineOperation({
  method: "get",
  path: "/items",
  summary: "List items",
  access: "public",
  success: { status: 200, description: "Items" },
  errorStatuses: [],
});

describe("route set registration", () => {
  it("rejects an operation with params and no notFoundMessage", () => {
    const routeSet = createRouteSet();
    const operation = defineOperation({
      method: "get",
      path: "/items/:id",
      summary: "Read an item",
      access: "public",
      params: objectIdParamsSchema,
      success: { status: 200, description: "Item" },
      errorStatuses: [404],
    });

    expect(() => {
      routeSet.route(operation, () => undefined);
    }).toThrow("GET /items/:id declares params without notFoundMessage");
  });

  it("exposes the operation to response.locals and records mounted operations", async () => {
    const routeSet = createRouteSet();
    routeSet.route(listOperation, (_input, _request, response) => {
      response.json({ summary: response.locals.operation?.summary });
    });
    const app = express();
    mountRouteSet(app, "/api/v1/first", routeSet);
    mountRouteSet(app, "/api/v1/second", routeSet);

    const response = await request(app).get("/api/v1/first/items");

    expect(response.body).toEqual({ summary: "List items" });
    expect(app.locals.mountedOperations).toEqual([
      { basePath: "/api/v1/first", operation: listOperation },
      { basePath: "/api/v1/second", operation: listOperation },
    ]);
  });

  it("gives a session route the current user", async () => {
    const routeSet = createRouteSet();
    const operation = defineOperation({
      method: "get",
      path: "/me",
      summary: "Read the current member",
      access: "member",
      success: { status: 200, description: "Member" },
      errorStatuses: [401, 403],
    });
    routeSet.route(operation, ({ currentUser }, _request, response) => {
      response.json({ id: currentUser.id });
    });
    const app = createRouteSetTestApp(routeSet);

    const response = await request(app).get("/api/me").set("x-test-role", "MEMBER");

    expect(response.body).toEqual({ id: "2" });
  });

  it("serves a static mount next to the operations", async () => {
    const routeSet = createRouteSet();
    routeSet.staticMount("/assets", (_request, response) => {
      response.send("asset");
    });
    const app = createRouteSetTestApp(routeSet);

    const response = await request(app).get("/api/assets/file.js");

    expect(response.text).toBe("asset");
    expect(routeSet.operations).toEqual([]);
  });
});
