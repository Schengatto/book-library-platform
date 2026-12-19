import { Types, type Connection } from "mongoose";
import { createHold } from "#src/modules/circulation/application/create-hold";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { FIXTURE_NOW } from "./circulation-fixtures";

export function placeHoldFixture(
  connection: Connection,
  memberId: string,
  referenceId: string,
  now: Date = FIXTURE_NOW,
): Promise<StoredBorrowing> {
  return connection.transaction((session) =>
    createHold(connection, session, {
      memberId: new Types.ObjectId(memberId),
      referenceId: new Types.ObjectId(referenceId),
      source: "ONLINE",
      now,
    }),
  );
}
