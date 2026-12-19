import { Types, type Connection } from "mongoose";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { writeHoldExpired, writeHoldPlaced } from "#src/modules/circulation/infrastructure/circulation-events";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { startReplicaSetDatabase, type TestDatabase } from "../../../support/replica-set-database";

const NOW = new Date("2027-03-01T10:00:00Z");
const EXPIRES_AT = new Date("2027-03-03T10:00:00Z");

function buildBorrowing(): StoredBorrowing {
  return {
    _id: new Types.ObjectId(),
    memberId: new Types.ObjectId(),
    referenceId: new Types.ObjectId(),
    isbn: "0000000001",
    title: "Dune",
    author: "Frank Herbert",
    status: "HELD",
    active: true,
    source: "ONLINE",
    heldAt: NOW,
    holdExpiresAt: EXPIRES_AT,
    pickedUpAt: null,
    dueDate: null,
    closedAt: null,
    retailPriceCents: null,
    purchaseDay: null,
    lateDaysPosted: 0,
    lateFeesCents: 0,
    dueSoonQueued: false,
    overdueQueued: false,
  };
}

describe("circulation events", () => {
  let database: TestDatabase;
  let connection: Connection;

  beforeAll(async () => {
    database = await startReplicaSetDatabase();
    connection = database.connection;
  }, 120_000);

  afterAll(async () => {
    await database.stop();
  });

  it("writes HoldExpired with the hold-expired template and only title and author", async () => {
    const borrowing = buildBorrowing();

    await connection.transaction((session) => writeHoldExpired(connection, session, borrowing, "anna@library.test", NOW));

    const row = await connection.model(OUTBOX_MODEL).findOne({ eventKey: `hold-expired:${borrowing._id.toHexString()}` }).lean();
    expect(row).toMatchObject({
      event: "HoldExpired",
      template: "hold-expired",
      to: "anna@library.test",
      status: "PENDING",
      data: { title: "Dune", author: "Frank Herbert" },
    });
  });

  it("writes HoldPlaced to the member with the hold-ready template and the expiry as an ISO string", async () => {
    const borrowing = buildBorrowing();

    await connection.transaction((session) => writeHoldPlaced(connection, session, borrowing, "anna@library.test", NOW));

    const row = await connection.model(OUTBOX_MODEL).findOne({ eventKey: `hold-ready:${borrowing._id.toHexString()}` }).lean();
    expect(row).toMatchObject({
      event: "HoldPlaced",
      template: "hold-ready",
      to: "anna@library.test",
      data: { title: "Dune", author: "Frank Herbert", holdExpiresAt: "2027-03-03T10:00:00.000Z" },
    });
  });
});
