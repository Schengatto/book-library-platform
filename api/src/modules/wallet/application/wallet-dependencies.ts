import type { Connection } from "mongoose";
import type { Logger } from "#src/shared/logging/logger";

export interface WalletDependencies {
  connection: Connection;
  logger: Logger;
}
