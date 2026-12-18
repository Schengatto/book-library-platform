import { AfterAll, Before, BeforeAll } from "@cucumber/cucumber";
import { getTestConnection, startTestDatabase, stopTestDatabase } from "./test-database";

BeforeAll(async () => {
  await startTestDatabase();
});

Before(async () => {
  await getTestConnection().dropDatabase();
});

AfterAll(async () => {
  await stopTestDatabase();
});
