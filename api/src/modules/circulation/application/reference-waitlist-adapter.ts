import { Types, type Connection } from "mongoose";
import type { ReferenceWaitlist } from "#src/modules/catalogue/reference-waitlist";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import type { Logger } from "#src/shared/logging/logger";
import { cancelReferenceWaitlist } from "./cancel-reference-waitlist";
import { serveFreeCopies } from "./serve-waitlist";

export interface ReferenceWaitlistDependencies {
  connection: Connection;
  logger: Logger;
  businessClock: BusinessClock;
}

export function createReferenceWaitlist({
  connection,
  logger,
  businessClock,
}: ReferenceWaitlistDependencies): ReferenceWaitlist {
  return {
    runInTransaction: (work) => connection.transaction(work),
    serveFreeCopies: (session, referenceId) =>
      serveFreeCopies({ connection, logger }, session, new Types.ObjectId(referenceId), businessClock.now()),
    cancelWaitlist: (session, referenceId) =>
      cancelReferenceWaitlist(connection, session, new Types.ObjectId(referenceId), businessClock.now()),
  };
}
