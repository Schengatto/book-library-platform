import { After, AfterAll, Before, BeforeAll } from "@cucumber/cucumber";
import { registerModels } from "#src/shared/db/register-models";
import { syncAllIndexes } from "#src/shared/db/sync-indexes";
import { expectLedgerConsistent } from "../../test/support/ledger-check";
import { getTestConnection, startTestDatabase, stopTestDatabase } from "./test-database";

BeforeAll(async () => {
  await startTestDatabase();
});

Before(async () => {
  const connection = getTestConnection();
  await connection.dropDatabase();
  registerModels(connection);
  await syncAllIndexes(connection);
});

After({ tags: "not @ledger-closure-pending" }, async () => {
  await expectLedgerConsistent(getTestConnection());
});

AfterAll(async () => {
  await stopTestDatabase();
});
