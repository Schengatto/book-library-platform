import type { Server } from "node:http";
import type { Express } from "express";

export const serverTimeouts = { headersTimeoutMs: 10_000, requestTimeoutMs: 30_000 } as const;

export function listen(app: Express, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, (error?: Error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(server);
    });
    server.headersTimeout = serverTimeouts.headersTimeoutMs;
    server.requestTimeout = serverTimeouts.requestTimeoutMs;
    server.once("error", reject);
  });
}
