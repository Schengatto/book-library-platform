import { Writable } from "node:stream";
import pino from "pino";
import { createLogger, redactedPaths } from "#src/shared/logging/logger";

describe("logger", () => {
  it("creates a logger at the requested level", () => {
    expect(createLogger("warn").level).toBe("warn");
  });

  it("redacts cookies, authorization and signature headers and passwords", () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(String(chunk));
        callback();
      },
    });
    const logger = pino({ redact: redactedPaths }, sink);

    logger.info({
      req: { headers: { cookie: "sid=abc", authorization: "Bearer token-value", "x-signature": "signature-value" } },
      user: { password: "hunter2" },
    });

    const output = lines.join("");
    expect(output).not.toContain("sid=abc");
    expect(output).not.toContain("token-value");
    expect(output).not.toContain("signature-value");
    expect(output).not.toContain("hunter2");
  });

  it("redacts the set-cookie response header and body secrets", () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(String(chunk));
        callback();
      },
    });
    const logger = pino({ redact: redactedPaths }, sink);

    logger.info({
      res: { headers: { "set-cookie": "sid=session-value" } },
      req: { body: { password: "body-password", token: "reset-token-value", email: "a@b.c" } },
    });

    const output = lines.join("");
    expect(output).not.toContain("session-value");
    expect(output).not.toContain("body-password");
    expect(output).not.toContain("reset-token-value");
    expect(output).toContain("a@b.c");
  });
});
