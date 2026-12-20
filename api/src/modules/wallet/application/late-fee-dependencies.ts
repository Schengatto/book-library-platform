import type { Connection } from "mongoose";
import type { Logger } from "#src/shared/logging/logger";

export interface LateFeeDependencies {
  connection: Connection;
  logger: Logger;
}
