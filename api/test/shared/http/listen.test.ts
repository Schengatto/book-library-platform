import express from "express";
import type { AddressInfo } from "node:net";
import { listen } from "#src/shared/http/listen";

describe("listen", () => {
  it("resolves with the server once it listens", async () => {
    const server = await listen(express(), 0);

    expect(server.listening).toBe(true);
    await new Promise((resolve) => server.close(resolve));
  });

  it("sets the header and request timeouts", async () => {
    const server = await listen(express(), 0);

    expect(server.headersTimeout).toBe(10_000);
    expect(server.requestTimeout).toBe(30_000);
    await new Promise((resolve) => server.close(resolve));
  });

  it("rejects when the port is already taken", async () => {
    const first = await listen(express(), 0);
    const takenPort = (first.address() as AddressInfo).port;

    await expect(listen(express(), takenPort)).rejects.toMatchObject({ code: "EADDRINUSE" });

    await new Promise((resolve) => first.close(resolve));
  });
});
