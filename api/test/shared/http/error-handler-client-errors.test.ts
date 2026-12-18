import request from "supertest";
import { createTestApp } from "./error-test-app";

describe("error handler client errors", () => {
  it("maps an exposed 413 to PAYLOAD_TOO_LARGE", async () => {
    const response = await request(createTestApp()).get("/too-large");

    expect(response.status).toBe(413);
    expect(response.body.error).toEqual({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large", details: {} });
  });

  it.each(["/charset", "/encoding"])("maps %s to 415 UNSUPPORTED_MEDIA_TYPE", async (path) => {
    const response = await request(createTestApp()).get(path);

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("maps any other exposed 4xx to 400 BAD_REQUEST without the original message", async () => {
    const response = await request(createTestApp()).get("/other-client-error");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
    expect(response.text).not.toContain("internal detail");
  });

  it("keeps a 4xx that is not exposed as INTERNAL_ERROR", async () => {
    const response = await request(createTestApp()).get("/hidden-client-error");

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
  });

  it("keeps an exposed 5xx as INTERNAL_ERROR", async () => {
    const response = await request(createTestApp()).get("/server-error-exposed");

    expect(response.status).toBe(500);
  });

  it("logs a client error at warn level", async () => {
    const logLines: string[] = [];

    await request(createTestApp(logLines)).get("/too-large");

    expect(JSON.parse(logLines.join("").trim()).level).toBe(40);
  });

  it("logs only the safe fields of a client error", async () => {
    const logLines: string[] = [];

    await request(createTestApp(logLines)).get("/too-large");

    const entry = JSON.parse(logLines.join("").trim());
    expect(entry).toMatchObject({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      errorType: "entity.too.large",
      msg: "Client error",
    });
    expect(entry.err).toBeUndefined();
    expect(logLines.join("")).not.toContain("internal detail of the parser");
  });

  it("does not resolve an inherited property name as a known client error type", async () => {
    const response = await request(createTestApp()).get("/inherited-type");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });
});
