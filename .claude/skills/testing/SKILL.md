---
name: testing
description: Use when writing or choosing tests in api or web. Covers the test levels of the technical design, FakeClock, InMemoryJobQueue, MongoMemoryReplSet, fast-check for money only, BDD against the application layer, and the ledger check.
---

# Testing

Source: TD 14. Every rule is tested in one place only: before writing a test, check that no other level already covers the rule.

## Levels

| Level | What | Tools |
|---|---|---|
| Unit | Brussels days, prefix keys, normalisation, eligibility, CSV mapping, pure domain functions | Jest |
| Property-based | Money only: late fee never exceeds the retail price, is monotonic, counts whole days across DST; balance equals the sum of transactions | fast-check |
| BDD | Scenarios from the FD rules, run against the application layer, not HTTP | Cucumber, tsx, mongodb-memory-server |
| Concurrency | 20 concurrent holds on 1 copy give 1 hold; limit of 3; join vs release; reconcile vs hold | Jest, mongodb-memory-server |
| HTTP | Auth flows, role checks, validation errors | Supertest |
| Queue | In-memory adapter in every test; one integration test with real Redis | Jest |
| Front-end | Search debounce, stale responses, button states, error mapping | Vitest, React Testing Library |

## Test doubles

- `FakeClock` implements `BusinessClock`. `advance` and `set` move it by hand; `now()` returns a fresh `Date` each call. Never use real timers or `new Date()` in a test.
- `InMemoryJobQueue` implements the `JobQueue` port. Use `drain` to run queued jobs and `tick` to run schedulers. Every test uses it; only one integration test uses `BullMqJobQueue` with real Redis.
- `api/test/shared/queue/bullmq-job-queue.int.test.ts` runs only when `REDIS_URL` is set (for example `redis://localhost:6379` on `redis:8.12.2-alpine`) and is skipped otherwise.
- `MongoMemoryReplSet` gives the replica set that transactions need. Start it in `beforeAll`, clean collections between tests, stop it in `afterAll`. Create the indexes the test depends on explicitly (`autoIndex` is false).

## BDD

- Features in `api/features/`, steps beside them. Start the replica set in `BeforeAll`, clean the database in `Before`.
- The World holds a `FakeClock`. Steps call application commands and queries, never HTTP.
- Write scenarios in domain language from the FD, with euro amounts and Brussels dates.

## Property-based tests

Use fast-check for money only. Do not use it for other code.

## Ledger check

After every BDD scenario and every concurrency test, for each member:

- `balanceCents` equals the sum of the member's transactions.
- `balanceCents` equals `balanceAfterCents` of the last transaction.

A drift fails the test that caused it. The check is wired in E5, when the wallet exists; until then do not add a placeholder.

## Working rules

- Write the code first, then its tests. Run only the test files you wrote or changed.
- Files stay under 180 lines. Split helpers into a `test/support` folder.
- No comments; the test name states the rule.
- Assert behaviour, not implementation. No snapshot of whole API responses.
