import assert from "node:assert/strict";
import { Then, When } from "@cucumber/cucumber";
import {
  createQueueDueSoonReminders,
  createQueueOverdueReminders,
} from "#src/modules/circulation/application/queue-reminders";
import { OUTBOX_MODEL } from "#src/modules/notifications/outbox-model";
import { memberIdOf } from "../support/member-id";
import type { LibraryWorld } from "../support/world";

When("the due soon reminder job runs", async function (this: LibraryWorld) {
  await createQueueDueSoonReminders({ connection: this.connection, businessClock: this.clock })();
});

When("the overdue reminder job runs", async function (this: LibraryWorld) {
  await createQueueOverdueReminders({ connection: this.connection, businessClock: this.clock })();
});

Then(
  "{string} has {int} {string} emails queued",
  async function (this: LibraryWorld, name: string, emailCount: number, template: string) {
    const queued = await this.connection
      .model(OUTBOX_MODEL)
      .countDocuments({ userId: memberIdOf(this, name), template });
    assert.equal(queued, emailCount);
  },
);
