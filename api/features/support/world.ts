import { setDefaultTimeout, setWorldConstructor, World } from "@cucumber/cucumber";
import type { Connection } from "mongoose";
import { FakeClock } from "#src/shared/clock/fake-clock";
import { getTestConnection } from "./test-database";

const startupTimeoutMs = 120_000;

export class LibraryWorld extends World {
  readonly clock = new FakeClock(new Date("2027-01-01T00:00:00Z"));
  readonly connection: Connection = getTestConnection();
  foundTitles: string[] = [];
  referenceId = "";
  memberId = "";
  readonly namedMemberIds = new Map<string, string>();
  memberCommitments = 0;
  memberBalanceCents = 0;
  lastError: unknown = null;
  lastPaymentId = "";
  lastPaymentAmountCents = 0;
  lastOutcomes: string[] = [];
}

setDefaultTimeout(startupTimeoutMs);
setWorldConstructor(LibraryWorld);
