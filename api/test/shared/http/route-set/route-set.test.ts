import type { RequestHandler } from "express";
import request from "supertest";
import { z } from "zod";
import { defineOperation } from "#src/shared/http/route-set/operation";
import { createRouteSet } from "#src/shared/http/route-set/route-set";
import { objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";
import { createRouteSetTestApp } from "./route-set-test-app";

const objectId = "0123456789abcdef01234567";
const emailBodySchema = z.object({ email: z.string().trim().toLowerCase() }).strict();
const pageQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1) }).strict();

const renameOperation = defineOperation({
  method: "post",
  path: "/items/:id/email",
  summary: "Change the email of an item",
  access: "public",
  params: objectIdParamsSchema,
  body: emailBodySchema,
  notFoundMessage: "Item not found",
  success: { status: 200, description: "Changed" },
  errorStatuses: [400, 404],
});

const listOperation = defineOperation({
  method: "get",
  path: "/items",
  summary: "List items",
  access: "public",
  query: pageQuerySchema,
  success: { status: 200, description: "Items" },
  errorStatuses: [400],
});

const callbackOperation = defineOperation({
  method: "post",
  path: "/callback",
  summary: "Receive a callback",
  access: "provider",
  body: emailBodySchema,
  rawBody: true,
  success: { status: 204, description: "Received" },
  errorStatuses: [400],
});

function createParseApp(events: string[]) {
  const recordBefore: RequestHandler = (request, _response, next) => {
    const body = request.body as { email?: string } | undefined;
    events.push(`before:${body?.email ?? ""}`);
    next();
  };
  const recordAfter: RequestHandler = (request, _response, next) => {
    const body = request.body as { email: string };
    events.push(`after:${body.email}`);
    next();
  };
  const routeSet = createRouteSet();
  routeSet.route(
    renameOperation,
    ({ params, body }, _request, response) => {
      response.json({ id: params.id, email: body.email });
    },
    { beforeParse: [recordBefore], afterParse: [recordAfter] },
  );
  routeSet.route(listOperation, ({ query }, _request, response) => {
    response.json({ page: query.page });
  });
  routeSet.route(callbackOperation, ({ body }, request, response) => {
    const rawBody: unknown = request.body;
    const parsedBody: unknown = body;
    response.json({ parsed: parsedBody ?? null, raw: rawBody });
  });
  return { routeSet, app: createRouteSetTestApp(routeSet) };
}

describe("route set parse", () => {
  const events: string[] = [];
  const { app, routeSet } = createParseApp(events);

  beforeEach(() => {
    events.length = 0;
  });

  it("answers 400 VALIDATION_ERROR with the issues on a body mismatch", async () => {
    const response = await request(app).post(`/api/items/${objectId}/email`).send({ email: 42 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details.issues[0].path).toEqual(["email"]);
  });

  it("answers 400 on an unknown body key", async () => {
    const response = await request(app).post(`/api/items/${objectId}/email`).send({ email: "a@x.com", extra: 1 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 400 when both the body and the id are wrong", async () => {
    const response = await request(app).post("/api/items/abc/email").send({ email: 42 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("answers 404 with the operation message on a params mismatch", async () => {
    const response = await request(app).post("/api/items/abc/email").send({ email: "a@x.com" });

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({ code: "NOT_FOUND", message: "Item not found", details: {} });
  });

  it("runs beforeParse on the raw body and afterParse on the parsed body", async () => {
    const response = await request(app).post(`/api/items/${objectId}/email`).send({ email: "  A@X.com " });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: objectId, email: "a@x.com" });
    expect(events).toEqual(["before:  A@X.com ", "after:a@x.com"]);
  });

  it("gives the handler the parsed query with defaults applied", async () => {
    const defaulted = await request(app).get("/api/items");
    const coerced = await request(app).get("/api/items?page=3");

    expect(defaulted.body).toEqual({ page: 1 });
    expect(coerced.body).toEqual({ page: 3 });
  });

  it("answers 400 on an unknown query key", async () => {
    const response = await request(app).get("/api/items?sort=name");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("skips the body parse on a rawBody operation", async () => {
    const response = await request(app).post("/api/callback").send({ unexpected: true });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ parsed: null, raw: { unexpected: true } });
  });

  it("lists the registered operations in order", () => {
    expect(routeSet.operations).toEqual([renameOperation, listOperation, callbackOperation]);
  });
});

