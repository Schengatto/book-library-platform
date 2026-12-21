import express, { type Express } from "express";
import request from "supertest";
import { z } from "zod";
import { defineOperation } from "#src/shared/http/route-set/operation";
import { responseContractCheck } from "#src/shared/http/route-set/response-contract";
import { createRouteSet, mountRouteSet } from "#src/shared/http/route-set/route-set";

interface Answer {
  status: number;
  body: unknown;
}

const readBookOperation = defineOperation({
  method: "get",
  path: "/book",
  summary: "Read a book",
  access: "public",
  success: { status: 200, description: "The book", schema: z.strictObject({ title: z.string().trim(), readAt: z.iso.datetime() }) },
  errorStatuses: [404],
});

const removeBookOperation = defineOperation({
  method: "delete",
  path: "/book",
  summary: "Remove a book",
  access: "public",
  success: { status: 204, description: "Removed" },
  errorStatuses: [],
});

const validBook = { title: " Dune ", readAt: "2027-01-01T00:00:00.000Z" };
const envelope = { error: { code: "NOT_FOUND", message: "Book not found", details: {} } };

function createContractApp(answer: Answer): Express {
  const app = express();
  const respond = (response: express.Response): void => {
    response.status(answer.status).json(answer.body);
  };
  const routes = createRouteSet();
  routes.route(readBookOperation, (_input, _request, response) => {
    respond(response);
  });
  routes.route(removeBookOperation, (_input, _request, response) => {
    respond(response);
  });
  app.use(responseContractCheck());
  mountRouteSet(app, "/", routes);
  app.use((_request: express.Request, response: express.Response) => {
    respond(response);
  });
  return app;
}

async function read(answer: Answer, path = "/book") {
  return request(createContractApp(answer)).get(path);
}

describe("responseContractCheck", () => {
  it("sends a body that matches the success schema as it is, not as parsed", async () => {
    const response = await read({ status: 200, body: { title: " Dune ", readAt: new Date("2027-01-01T00:00:00Z") } });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(validBook);
  });

  it("fails a body with a field the schema does not declare", async () => {
    const response = await read({ status: 200, body: { ...validBook, isbn: "9780441013593" } });

    expect(response.status).toBe(500);
    expect(response.body.error.message).toContain("isbn");
  });

  it("fails a body with a missing field and names its path", async () => {
    const response = await read({ status: 200, body: { title: "Dune" } });

    expect(response.status).toBe(500);
    expect(response.body.error.message).toContain("readAt");
  });

  it("fails a status the operation does not declare", async () => {
    const response = await read({ status: 409, body: { error: { ...envelope.error, code: "LIMIT_REACHED" } } });

    expect(response.status).toBe(500);
    expect(response.body.error.message).toContain("status 409 is not declared");
  });

  it("fails a 503 answered by an operation other than the health check", async () => {
    const response = await read({ status: 503, body: { status: "unavailable" } });

    expect(response.status).toBe(500);
    expect(response.body.error.message).toContain("status 503 is not declared");
  });

  it("checks a declared error status against the error envelope", async () => {
    expect((await read({ status: 404, body: envelope })).status).toBe(404);
    expect((await read({ status: 404, body: { message: "Book not found" } })).status).toBe(500);
  });

  it.each([413, 415, 429, 500])("checks the middleware status %i against the error envelope only", async (status) => {
    expect((await read({ status, body: envelope })).status).toBe(status);
    expect((await read({ status, body: { message: "failed" } })).status).toBe(500);
  });

  it("does not check a 204 answer", async () => {
    const response = await request(createContractApp({ status: 204, body: { anything: true } })).delete("/book");

    expect(response.status).toBe(204);
  });

  it("checks an answer outside any operation against the error envelope only", async () => {
    expect((await read({ status: 404, body: envelope }, "/unknown")).status).toBe(404);
    expect((await read({ status: 401, body: { status: "denied" } }, "/unknown")).status).toBe(500);
  });
});
