# Book Library Platform

Interview case: an online platform where members of the Royal Library of Belgium search the catalogue, hold and borrow books and manage a wallet, and librarians manage the catalogue and the front desk.

- Brief: [resources/interview-case-book-library-platform.pdf](resources/interview-case-book-library-platform.pdf)
- Functional design: [docs/functional-design.md](docs/functional-design.md)
- Technical design: [docs/technical-design.md](docs/technical-design.md)

## Run

`docker compose up -d --build --wait` starts the whole stack. The web app is at http://localhost:8080 and Mailpit at http://localhost:8025, both bound to 127.0.0.1. No `.env` file is needed, as the defaults work; `.env.example` lists the variables. The catalogue fills a few seconds after the start: the API is usable as soon as `prepare-db` has finished, while `seed` imports the CSV in parallel and then stays idle. If the import fails before the stack is healthy, `up --wait` reports it; if it fails later, `docker compose ps -a` shows `seed` as exited and `docker compose logs seed` carries the error. To import the CSV again, run `docker compose restart seed`. To run them locally, run `npm run prepare-db -w api` first (indexes and librarian) and then `npm run seed -w api` (CSV import). `docker compose down` stops the stack and `docker compose down -v` also removes the data.

For local development with `npm run dev -w web`, the browser sends the origin `http://localhost:5173`, while the api accepts only `APP_BASE_URL`, which defaults to `http://localhost:8080`. Start the api with `APP_BASE_URL=http://localhost:5173`, or login and writes answer 403.

## Import anomalies

The seed never stops on a bad row. Every anomaly is logged with the level warn and recorded in the collection importAnomalies, and every run has one document in importRuns, so the person who runs the platform sees where the anomalies are and of which kind and decides what to do. There is no API and no screen for them, they are read with mongosh. Example:

```
$ docker compose exec mongo mongosh library
> const run = db.importRuns.find().sort({ startedAt: -1 }).limit(1).next()
> run
> db.importAnomalies.aggregate([{ $match: { runId: run._id } }, { $group: { _id: "$kind", rows: { $sum: 1 } } }])
> db.importAnomalies.find({ runId: run._id, kind: "INVALID_ISBN" }).limit(20)
```

The run shows status, recordsRead, inserted, existing, skipped and anomaliesByKind, and every anomaly shows the line where the record starts in the CSV file, the row id (the first unnamed column of the file), the raw isbn and a detail. The kinds are described in the technical design, section 4.10. A few checks help to trust the run:

- recordsRead should be close to the number of rows of the file, a large gap means that a malformed record swallowed the rows after it
- fewer documents in importAnomalies than the counters of anomaliesByKind mean that an anomaly write failed, and the log of the seed has the error
- a run that is still RUNNING after a minute is a crashed run
- on a database that is not reachable the error line in the log is the only record of the run

Every run adds its own run and its own anomalies, so a second seed on the same file records the same anomalies again under a new runId.

## Test

From the repository root: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:guards`, `npm run test:bdd` and `npm run build`. The BullMQ integration test runs only when `REDIS_URL` is set, for example after `docker run -d -p 6379:6379 redis:8.12.2-alpine` with `REDIS_URL=redis://localhost:6379`.

The API reference and the use of AI tools are added as the implementation lands.

## Assumptions

The brief leaves several rules open. The table lists each choice made to close them, why, and where the functional design applies it.

| # | Topic | Decision | Why | Where |
|---|---|---|---|---|
| 1 | Roles | A librarian account cannot hold or borrow books. | Keeps staff and member accounts separate; staff who want to borrow sign up as members. | [2](docs/functional-design.md#2-actors) |
| 2 | Email | Unique case-insensitively, stored lowercase. | `Anna@x.be` and `anna@x.be` are the same mailbox. | [5.1](docs/functional-design.md#51-sign-up-member) |
| 3 | Password | At least 10 characters, no other complexity rule. | Length matters more than character classes (NIST SP 800-63B). | [5.1](docs/functional-design.md#51-sign-up-member) |
| 4 | Sign-up | No email verification. | Not asked by the brief; listed as out of scope. | [5.1](docs/functional-design.md#51-sign-up-member) |
| 5 | Session | Expires after 7 days without activity, and 30 days after the login in any case. | Survives reloads and restarts, as asked, without living forever. | [5.2](docs/functional-design.md#52-login-session-and-logout) |
| 6 | Password reset | Link valid 1 hour, single use; a new request invalidates older links; a reset ends all sessions. | Limits the damage of a leaked link or a stolen session. | [5.3](docs/functional-design.md#53-password-reset) |
| 7 | Librarians | One librarian is seeded, credentials in this README; no screen to create more. | The brief only asks for one seeded librarian. | [5.4](docs/functional-design.md#54-librarians) |
| 8 | Account deletion | Refused with an active hold or loan, or a negative balance. The check and the deletion happen in one step, so a hold placed at the same moment cannot slip through. | The library must get its books and its money back first. | [5.5](docs/functional-design.md#55-account-deletion-member) |
| 9 | Account deletion | Personal data erased, waitlist entries removed, history kept anonymised. | Stock and money history must stay consistent; a waitlist entry reserves nothing, so it does not block the deletion. | [5.5](docs/functional-design.md#55-account-deletion-member) |
| 10 | Account deletion | A positive balance is forfeited and recorded as a transaction. | There is no real payment provider to refund to; a production system would refund it. | [5.5](docs/functional-design.md#55-account-deletion-member) |
| 11 | Account deletion | A top-up confirmed by the provider after the deletion is not credited. The payment is recorded as orphaned and logged for a manual refund, and the provider gets a positive answer. | There is no wallet left to credit, the money received must stay traceable, and an error answer would make the provider call again forever. | [5.5](docs/functional-design.md#55-account-deletion-member), [8.2](docs/functional-design.md#82-top-up) |
| 12 | Reference | The ISBN identifies a reference and cannot be edited. A final lowercase x is stored as uppercase X. | It is the natural key of an edition and the seed deduplicates on it, so 080442957x and 080442957X must be the same key. | [6.1](docs/functional-design.md#61-reference) |
| 13 | Retail price | The CSV has no price: every reference gets €20.00 by default, editable by librarians. | The late-fee purchase rule needs a price. | [6.1](docs/functional-design.md#61-reference) |
| 14 | Copies | Cannot be lowered below the copies held or on loan. Copies are counted, not tracked one by one. | The brief only gives a copy count per reference. | [6.2](docs/functional-design.md#62-librarian-management), [7.1](docs/functional-design.md#71-availability) |
| 15 | Reference deletion | Refused with active holds or loans; its waitlist is cancelled with an email. | A book out on loan must stay traceable. | [6.2](docs/functional-design.md#62-librarian-management) |
| 16 | Search | Word prefix match on title and author, case- and accent-insensitive, at least 2 characters per word, all words must match. | Fits search-as-you-type and can be served by an index at 100M references. | [6.3](docs/functional-design.md#63-search) |
| 17 | Search | Common words (the, of, and, a, de, la, le, der, het) are ignored in title and author, in the catalogue and in the typed text. A search made only of them counts as an empty filter. | These words appear in a large part of the titles and would match millions of references without narrowing the result. | [6.3](docs/functional-design.md#63-search) |
| 18 | Search | Ordered by title (by year for year-only searches), no total count. "Load more" continues right after the last result shown, not from a page number. | Counting millions of matches is slow and not useful. Continuing from the last result never repeats or skips a result when the catalogue changes between two clicks. | [6.3](docs/functional-design.md#63-search), [10.3](docs/functional-design.md#103-s5-catalogue-search) |
| 19 | Seed data | Year 0 means unknown. HTML entities are decoded and the HTML tags that appear after decoding are removed. The row B00009ANY9 (an Amazon ASIN, not an ISBN) is skipped, logged and recorded as an anomaly, like every other row the seed cannot load. A final lowercase x is uppercased, and the second row of the same ISBN is recorded as a duplicate in the file. Same title and author with different ISBNs stay separate editions. | Found in books_sample.csv: 185 rows with year 0, 522 rows with HTML entities (521 with &amp;amp; and 1 with &amp;lt;i&gt;), 1 ASIN, 3 ISBNs ending with x, 378 repeated title and author pairs. | [6.4](docs/functional-design.md#64-seed) |
| 20 | Seed | An existing reference is never overwritten. | Librarian edits survive a restart. | [6.4](docs/functional-design.md#64-seed) |
| 21 | Hold | Placing a hold needs a balance of at least €3.00, and any late day not charged yet is charged before the check. | The brief says a hold cannot make the balance negative, and the check must use the real balance. | [7.2](docs/functional-design.md#72-placing-a-hold-member-online) |
| 22 | Hold ready email | Sent when the hold is created. | An online hold reserves a copy at once, so it is ready immediately. | [7.2](docs/functional-design.md#72-placing-a-hold-member-online) |
| 23 | Cancel | A cancel after the hold expiry time is refused. The hold counts as expired and the fee is not refunded, even if the expiry job has not run yet. | Same rule as the pickup: the result must not depend on job timing. | [7.3](docs/functional-design.md#73-cancelling-a-hold-member) |
| 24 | Hold expiry | The expiry time decides: a hold past 48 hours cannot be collected even if the expiry job has not run yet. | The result must not depend on job timing. | [7.4](docs/functional-design.md#74-hold-expiry-scheduler) |
| 25 | Waitlist | Joining is refused while a copy is free (the member places a hold instead). A member cannot wait for a book they already hold, borrow or wait for. Waitlist entries do not count toward the limit of 3. | The brief allows the waitlist only when no copy is free. Waiting reserves nothing. | [7.5](docs/functional-design.md#75-waitlist) |
| 26 | Waitlist | "Eligible" means passing the hold rules (fewer than 3 holds and loans, balance not negative and at least €3.00). Ineligible members are skipped but keep their place. | The automatic hold charges €3 and must respect the same limits as a manual one. | [7.5](docs/functional-design.md#75-waitlist) |
| 27 | Waitlist | The list is read in order of joining, 20 entries at a time, until every free copy is assigned or the list runs out. | "The first eligible member" can be far down the list, and several copies can free up together when a librarian adds copies. | [7.5](docs/functional-design.md#75-waitlist) |
| 28 | Waitlist | Joining is the member's consent to the automatic €3.00 charge when a copy is assigned. The Join waitlist button states it. | The automatic hold takes money without a click at that moment, so the member must know it when joining. | [7.5](docs/functional-design.md#75-waitlist), [10.4](docs/functional-design.md#104-s6-book-page) |
| 29 | Waitlist | Every minute the platform serves the references with a free copy and waiting members. A skipped member who becomes eligible later is served within about one minute if a copy is still free. Until then anyone can hold the free copy. | A free copy must not stay idle while an eligible member waits, nor stay blocked for a member who may never top up. One minute of delay is acceptable. | [7.5](docs/functional-design.md#75-waitlist) |
| 30 | Due date | The Brussels calendar day 21 days after pickup; on time until the end of that day. | Late fees are counted in Brussels calendar days. | [7.6](docs/functional-design.md#76-pickup-librarian-desk) |
| 31 | Return | The return of a loan already closed as purchased is refused. The desk shows that the book now belongs to the member. | The member has paid the retail price through the late fees. | [7.7](docs/functional-design.md#77-return-librarian-desk) |
| 32 | History | Holds and loans keep the title, author and ISBN they had when placed. | The history must stay readable after the reference is deleted. | [7.8](docs/functional-design.md#78-history) |
| 33 | Wallet | The transaction list groups the late fees of a loan in one expandable line. Every daily transaction stays visible inside it. | A loan late for 100 days would fill the list with 100 lines of €0.20. | [8.1](docs/functional-design.md#81-balance-and-transactions) |
| 34 | Top-up | Between €1.00 and €500.00. | Bounds for a mock provider. | [8.2](docs/functional-design.md#82-top-up) |
| 35 | Top-up | The provider signs each confirmation with a shared secret. A confirmation with a missing or wrong signature is rejected. Every signed confirmation is recorded as a payment with its outcome. | The confirmation endpoint is public: without the signature anyone could credit any wallet. The payment record makes repeated calls harmless and keeps orphaned payments traceable. | [8.2](docs/functional-design.md#82-top-up) |
| 36 | Late fees | Each late day is charged as its own transaction within a few minutes after midnight Brussels time, exactly once. Any day not charged yet is charged first before a hold (online or from the waitlist) and at return. | The balance and "My loans" show fees as they build up, each cent points to its loan and day, and the hold rules always use the real balance. | [8.3](docs/functional-design.md#83-late-fees) |
| 37 | Purchase | The purchase day is fixed at pickup (the day the fees reach the retail price) and the loan closes as purchased within a few minutes after midnight of that day. The last late fee is capped so the total equals the retail price, and the price is fixed on the loan when it starts. A purchased loan cannot be returned or purchased again. | Fees must stop exactly at the price, a later price edit must not change a running loan, and the copy must leave the stock only once. | [8.4](docs/functional-design.md#84-purchase-by-late-fees) |
| 38 | Reminders | Due soon is sent on the Brussels calendar day 2 days before the due date, overdue on the day 7 days after it, and only if the loan is still active. | "2 days before" and "7 days after" need a time zone and a rule for loans already closed. | [9.1](docs/functional-design.md#91-emails) |
| 39 | Emails | Up to 8 attempts with growing delays, then marked failed. | "Retry sends that fail" needs a limit. | [9.2](docs/functional-design.md#92-delivery-rules) |
| 40 | Emails | An email not yet sent when the member deletes the account is dropped. | The address is erased with the account. | [9.2](docs/functional-design.md#92-delivery-rules) |
| 41 | Time travel | A development-only switch moves the business clock, so a reviewer can see hold expiry, reminders, late fees and purchase. It is disabled by default and sessions, reset links and expiring records keep the real time. | Waiting 48 hours or 100 days is not possible during a review. | [Technical design 7](docs/technical-design.md#7-time) |
| 42 | Forgot password | When the request is rate limited, the screen says "Too many attempts, retry later" instead of the usual neutral message. | The limits count requests per network address and per typed email, whether the account exists or not, so the message reveals nothing about the account, and the member knows that no email is on its way. | [10.2](docs/functional-design.md#102-s1-login-s2-sign-up-s3-forgot-password-s4-reset-password) |

## Design decisions

The main technical choices. The technical design describes each one in the linked chapter.

| Decision | Choice | Why | Alternative rejected |
|---|---|---|---|
| [Catalogue search at 100M](docs/technical-design.md#6-catalogue-search-at-100m-references) | Word prefix keys on MongoDB multikey indexes behind a search port, stop-words removed from keys and queries, keyset pagination. The production path is MongoDB Search on Community Edition (mongot, GA June 2026). | Read-your-writes and no extra infrastructure in the compose file. The search port lets the engine change without touching the use cases. | Regex on title and author (full scan at 100M). MongoDB $text (no prefix match). Elasticsearch now (one more service to run and sync, eventually consistent). |
| [Bulk ingestion](docs/technical-design.md#65-bulk-ingestion) | The seed upserts in unordered batches, four at a time, with $setOnInsert on the unique isbn. Measured on the real CSV file it was 4.3 times faster than the sequential ordered batches, with the same peak memory. | Memory is limited on the target hosts, so the speed comes from bulk writes and parallelism and not from a bigger mongod memory setting. | insertOne per document (12 times slower), Model.insertMany, mongoimport (skips the normalisation), indexes kept during a first load (2.26 times more index). |
| [Wallet ledger](docs/technical-design.md#46-wallettransactions-and-payments) | Append-only walletTransactions: no update or delete, a correction is a new transaction of opposite sign. The balance on the member is a cache, checked against the ledger after every test scenario. | The brief asks that every change to a balance is traceable to its cause. A balance edited in place cannot be traced. | A balance field updated in place with a separate log (the two can drift and nobody knows which one is right). |
| [Late fees](docs/technical-design.md#8-jobs-worker) | One ledger transaction per late day, with the key late-fee:{loanId}:{day}. Reconciled by a job every 5 minutes, before holds and at return, guarded by the days already posted on the loan, so overlapping runs post each day once. The purchase day is fixed at pickup. | The ledger is the truth: the balance always equals the sum of the transactions and each cent points to its loan and day. | Fees computed on read and posted once at return or purchase: the balance would differ from the ledger while a loan is late. |
| [Jobs](docs/technical-design.md#8-jobs-worker) | Redis and BullMQ job schedulers on fixed intervals (from every 2 seconds for the outbox relay to every 5 minutes for late fees and reminders). Each run processes everything due by the business clock. | A run missed during a restart is caught up by the next one, and a time travel jump is processed at once. Several workers never run the same job twice. | Cron at a fixed time (a missed run waits a day). Timers inside the API (one per instance, lost on restart). |
| [Emails](docs/technical-design.md#9-email-delivery) | Transactional outbox in MongoDB, written in the same transaction as the business change. A relay moves the rows to the BullMQ queue emails with jobId equal to the event key, and the queue retries failed sends. The reset link stays in the row only until the delivery, and in production it would be stored encrypted. | "Once per event" survives crashes and several API instances: the outbox row exists only if the change committed, and the jobId deduplicates the relay. | Sending from the request (lost on crash, sent twice on retry). Queue only (the job is lost if the process dies between the commit and the enqueue). |
| [Persistence](docs/technical-design.md#5-consistency-and-concurrency) | MongoDB 9 with Mongoose 9, multi-document transactions and conditional updates for every race. | The database decides the races (last copy, limit of 3, balance, waitlist join against a release), even with several API instances. | Locks in Redis (a lock can expire in the middle of an operation and the database stays unprotected). |
| [Time](docs/technical-design.md#7-time) | Two clocks: a business clock for holds, loans, fees and reminders, with development-only time travel, and the real time for sessions, reset tokens and expiring records. | Expiry, late fees and purchase can be shown in a review without waiting days, while time travel never logs a user out or revives a reset link. | One clock for everything (time travel would break sessions and tokens). Time travel only through fake timers in tests (nothing to show in a review). |
| [Payments](docs/technical-design.md#10-security) | Top-up callback signed with HMAC on the raw body and a timestamp, and a payments collection with a unique payment id. | Without the signature the public callback credits any wallet. The payments collection makes repeated calls harmless and records orphaned payments of deleted accounts. | Unsigned callback with idempotency on the wallet transaction only (anyone could credit any wallet, and an orphaned payment would leave no record). |
| [Code structure](docs/technical-design.md#3-repository-layout) | DDD light: full domain, application and infrastructure layers only in circulation and wallet. | The business rules live in those two modules. The other modules are mostly CRUD and full layers there would add code without value. | Full layers in every module (ceremony around CRUD). Flat controllers and services everywhere (the circulation rules scattered across handlers). |
| [Tests](docs/technical-design.md#14-testing) | Jest with ts-jest on CommonJS, Cucumber scenarios for the business rules, fast-check property-based tests for the money maths, concurrency tests on a real replica set. | The scenarios read like the functional design, the money maths needs more cases than hand-written examples, and the races show up only on a real database. | ESM in Jest (still experimental). jest-cucumber (not maintained since 2024). Mocked database for the races (hides them). |
| AI-assisted development | Agent instructions, skills and sub-agents stay local and are not committed. docs/ai-usage.md, added with the implementation, describes them and how they were used. | The brief allows AI tools and asks how they were used. | None. |

## With more time

The wallet would get the following:

- CSV export of the wallet transactions for members and librarians
- A scheduled reconciliation job that alerts when a cached balance differs from the ledger
- Real refund of a positive balance on account deletion, through the payment provider
