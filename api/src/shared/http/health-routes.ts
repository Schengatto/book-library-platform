import { Router } from "express";
import { ConnectionStates, type Connection } from "mongoose";

async function isMongoReachable(connection: Connection): Promise<boolean> {
  if (connection.readyState !== ConnectionStates.connected || !connection.db) {
    return false;
  }
  try {
    await connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

export function healthRoutes(connection: Connection): Router {
  const router = Router();
  router.get("/health", async (_request, response) => {
    const reachable = await isMongoReachable(connection);
    response.status(reachable ? 200 : 503).json({ status: reachable ? "ok" : "unavailable" });
  });
  return router;
}
