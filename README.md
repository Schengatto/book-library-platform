# Book Library Platform

Interview case: an online platform where members of the Royal Library of Belgium search the catalogue, hold and borrow books and manage a wallet, and librarians manage the catalogue and the front desk. The brief describes the rules of the library and leaves several of them open, it needs a catalogue search that holds at 100M references, and it allows AI tools while asking how they were used, so this README gives the assumptions taken on the open rules, the main design decisions and the steps to run the platform.

- Getting started, from a clean machine to the demo: [docs/getting-started.md](docs/getting-started.md)
- Functional design: [docs/functional-design.md](docs/functional-design.md)
- Technical design: [docs/technical-design.md](docs/technical-design.md)
- API reference: [docs/api-reference.md](docs/api-reference.md)
- Demo with time travel: [docs/demo-time-travel.md](docs/demo-time-travel.md)
- AI usage: [docs/ai-usage.md](docs/ai-usage.md)

Start from the chapters between Quick start and With more time, which take about ten minutes to read, while the rest of the README and the design documents are the detail behind them.

## Quick start

The whole platform starts from the repository root with Docker and the following command, and no .env file is needed:

```
$ docker compose up -d --build --wait
```

Once the command returns, the following addresses are available:

- web app: http://localhost:8080
- Mailpit, the mail catcher: http://localhost:8025
- Swagger UI of the api: http://localhost:8080/api/docs/

The seed imports resources/books_sample.csv a few seconds after the start, and a second run adds no duplicate. The librarian logs in with librarian@library.local and the password change-me, while a member signs up from the web app and tops up the wallet from the Wallet page before placing a hold. Node is needed only to run the tests or the apps outside Docker, and it should be Node 26 (the file .nvmrc), since an older version fails with "Temporal is not defined". The time-driven rules (hold expiry, reminders, late fees and purchase) can be seen in a few minutes from the browser only, since docker compose turns the time travel on: the librarian moves the business clock forward from the Swagger UI with POST /dev/clock and the worker picks up the jump within about 10 seconds, as described step by step in [docs/demo-time-travel.md](docs/demo-time-travel.md), and the full walk from a clean machine is in [docs/getting-started.md](docs/getting-started.md).

## Brief coverage

Every section of the brief is delivered. The table maps each one to the code and to the tests that cover it, where the api code is under api/src/modules and the screens are under web/src/features.

| Brief | Delivered | Code | Tests |
|---|---|---|---|
| 1. Accounts and authentication | Sign-up, login, logout that deletes the session on the server, session that survives a reload, password reset by email, one seeded librarian, account deletion | auth, accounts | api/test/modules/auth, api/test/modules/accounts, account-deletion.feature |
| 2. Catalogue | Add, edit and delete references, search by title, author and year range as you type, idempotent seed from the CSV file, CSV import from the web app | catalogue, imports, api/src/seed.ts | api/test/modules/catalogue, catalogue-search.feature, reference-management.feature |
| 3. Copies, holds and loans | 4 copies by default and editable, 48 h hold, pickup with a 21-day loan, expiry, limit of 3, one copy per reference, waitlist with automatic hold, returns, history for the member and for the librarian | circulation, api/src/jobs | api/test/modules/circulation, holds.feature, hold-lifecycle.feature, waitlist.feature, desk.feature |
| 4. Wallet | Top-up through a mock provider that may call twice, €3 hold fee with refund on cancel, late fees in Brussels days, purchase at the retail price, ledger of every change | wallet | api/test/modules/wallet, top-up.feature, late-fees.feature, purchase.feature |
| 5. Notifications | The four emails, Mailpit in the compose file, one email per event with several instances, retries | notifications, api/src/jobs | api/test/modules/notifications, reminders.feature |
| 6. Front-end | Every screen of the brief, as member and as librarian | web/src/features | 61 test files next to the screens |

## Where the hard parts are

The brief hides a few problems that decide if the platform is correct. Each one is solved and tested in the following way:

| Problem | Solution | Proof |
|---|---|---|
| Last copy, limit of 3 and one copy per reference under parallel requests | One transaction with conditional single-document updates on the member and on the reference, plus a partial unique index on the active borrowings (chapter [5 of the technical design](docs/technical-design.md#5-consistency-and-concurrency)) | place-hold.concurrency.test.ts and hold-transitions.concurrency.test.ts, with parallel requests on a real replica set |
| Payment provider that calls more than once | Callback signed with HMAC, payment moved from PENDING to SUCCEEDED with a conditional update, unique ledger key per payment, 409 PAYMENT_MISMATCH on a different amount | confirm-payment.concurrency.test.ts |
| Late fees in Belgian time | One ledger row per loan and per Brussels day, so a job that was down catches up without double charges, and the last fee is cut to reach exactly the retail price | late-fees.property.test.ts (fast-check), reconcile-late-fees.concurrency.test.ts, brussels-time.test.ts |
| Every balance change traceable to its cause | Append-only ledger with a typed cause on every row, refund as a new row of opposite sign, cached balance updated in the same transaction | ledger check run by the integration tests |
| Each email once per event | Transactional outbox with a unique event key, BullMQ job id derived from it, claim lease in the worker, up to 8 attempts with exponential backoff (chapter [9](docs/technical-design.md#9-email-delivery)) | email-delivery-concurrency.test.ts, queue-reminders-concurrency.test.ts |
| Search at 100M references | Word prefix keys on multikey indexes and keyset pagination, so no query scans the collection (chapter [6](docs/technical-design.md#6-catalogue-search-at-100m-references)) | query plans measured on 1M synthetic references |

## Known limits

The following limits are known and accepted for this delivery:

| Limit | Effect | Way out |
|---|---|---|
| Search with a common prefix and a rare combination | Only one word drives the index, while the other words and the year range are checked on the documents read, so a rare combination can reach the limit of 2 s and the api answers REFINE_SEARCH | MongoDB Search (mongot) as a second adapter of the search port ([chapter 6.4](docs/technical-design.md#64-limits-and-the-production-path)) |
| Search measured at 1M references, not 100M | The latency does not depend on the size of the collection, but the size of the prefix indexes at 100M (one key for each prefix of 2 to 10 characters of every word) is not measured | load test at 100M before production |
| Email at least once | If the worker crashes after the SMTP server accepts an email and before the row is marked as sent, the email goes out again after the lease of 60 s, with the same Message-ID, since exactly-once over SMTP is not possible | accepted |
| Rate limits in memory | With several api instances every instance counts on its own | Redis store for the rate limiter |
| Login limit per email | 5 failed logins in 15 minutes on one email block that email for the window, also when someone else types them | progressive delay instead of a hard block |
| Mock payment route always mounted | A member can pay its own pending top-up with no real money, as the brief asks for a mock provider | removed when a real provider is connected |
| Ledger append-only by convention | The repository exposes only insert and read, while the database itself would accept an update | database user without update and delete rights on the collection |
| Balance cache checked only by the tests | A drift between the cached balance and the ledger is not detected at runtime | scheduled reconciliation job |

## Left out

The delivery plan of [chapter 15 of the technical design](docs/technical-design.md#15-delivery-plan) names five items that are dropped first if the time runs out. Three of them were delivered (the waitlist-cancelled email, the rate limiting of the auth routes and of the account deletion, the history filters of the librarian), while two are not:

- the mongodb-atlas-local search profile of Docker Compose, which would show the production search adapter (MongoDB Search with mongot) locally, described as the production path in [chapter 6.4](docs/technical-design.md#64-limits-and-the-production-path)
- the end-to-end browser tests, since the flows are covered below the browser by the component tests of the front-end and the HTTP, integration and BDD tests of the api

## With more time

With more time the work would go on in the following order:

- load test of the search at 100M references
- MongoDB Search adapter behind the same search port
- end-to-end browser tests of hold, pickup, return and top-up
- Redis store for the rate limits and a softer login limit
- scheduled reconciliation of cached balances and commitment counters
- database rights that make the ledger append-only
- metrics and alerts on the queues (failed emails, late-fee job lag)
- CSV export of the wallet transactions for members and librarians
- real refund of a positive balance on account deletion, through the payment provider

## Test

The suite has 208 test files and 12 Gherkin feature files on the following levels:

- unit tests of the domain rules
- integration tests on a real MongoDB replica set (mongodb-memory-server)
- HTTP tests with a contract check against the OpenAPI document
- BDD scenarios against the application layer (Cucumber)
- property tests on money with fast-check
- component tests of the front-end (Vitest and Testing Library)

CI runs all of them on every pull request, together with lint, type check, build, npm audit and a smoke test of docker compose up. The tests need Node 26, as described in the Quick start chapter.

From the repository root the gates run with the following commands:

```
$ npm run lint
$ npm run typecheck
$ npm test
$ npm run test:guards
$ npm run test:bdd
$ npm run build
```

The BullMQ integration test runs only when REDIS_URL is set, example after docker run -d -p 6379:6379 redis:8.12.2-alpine with REDIS_URL=redis://localhost:6379.

## API reference

The api answers under /api/v1 with JSON. [docs/api-reference.md](docs/api-reference.md) has the session and origin rules, the error envelope, the table of every endpoint and one real request and response for each one, while the signatures and the rules behind them are in [chapter 11 of the technical design](docs/technical-design.md#11-api).

The same endpoints are described by an OpenAPI 3.1 document generated from the routes, [docs/openapi.json](docs/openapi.json), which CI regenerates and compares with the committed file.

The local stack starts with FEATURE_API_DOCS=true, so the api serves the document at http://localhost:8080/api/v1/openapi.json and a Swagger UI page over it at http://localhost:8080/api/docs/. The page is served by the api itself, with no CDN, and it follows these rules:

- Try it out works only from port 8080, the web origin: from the api port 3000 the Origin check answers 403 FORBIDDEN to every write
- a member or librarian session is opened with POST /auth/login on the page itself, and the cookie is then sent by the browser on every call
- the rate limits apply to Try it out like to any other client
- the payment callback can not be called from the page, since it needs the HMAC signature of the provider

With FEATURE_API_DOCS=false both paths answer 404 NOT_FOUND.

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
| AI-assisted development | AI as an executive assistant on small tasks with detailed instructions, one pull request per task reviewed before the merge. [docs/ai-usage.md](docs/ai-usage.md) describes the process and the tests around it. | The brief allows AI tools and asks how they were used. | None. |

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
| 7 | Librarians | One librarian is seeded, credentials in the chapter [Librarian account](#librarian-account); no screen to create more. | The brief only asks for one seeded librarian. | [5.4](docs/functional-design.md#54-librarians) |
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
| 41 | Time travel | A development-only switch moves the business clock, so a reviewer can see hold expiry, reminders, late fees and purchase, as the page [Demo with time travel](docs/demo-time-travel.md) shows. It is on in the local docker-compose.yml, where it also runs the time-driven jobs every 10 seconds, and off in the api configuration and in .env.example, while sessions, reset links and expiring records keep the real time. | Waiting 48 hours or 100 days is not possible during a review. | [Technical design 7](docs/technical-design.md#7-time) |
| 42 | Forgot password | When the request is rate limited, the screen says "Too many attempts, retry later" instead of the usual neutral message. | The limits count requests per network address and per typed email, whether the account exists or not, so the message reveals nothing about the account, and the member knows that no email is on its way. | [10.2](docs/functional-design.md#102-s1-login-s2-sign-up-s3-forgot-password-s4-reset-password) |

## Run in detail

The start of the stack is in the Quick start chapter, while the next chapters describe the librarian account, the import anomalies, the run outside Docker and the demo. [docs/getting-started.md](docs/getting-started.md) walks step by step through the prerequisites, the .env file, the URLs, a guided demo as member and as librarian, stop and reset, and the usual failures.

### Librarian account

The platform has no screen to create a librarian, so prepare-db creates one at the first start, as described in [chapter 5.4 of the functional design](docs/functional-design.md#54-librarians). Without a .env file the credentials are the following, and they are local defaults only, which should be changed before any deploy shared with other people:

```
LIBRARIAN_EMAIL=librarian@library.local
LIBRARIAN_PASSWORD=change-me
```

To use other credentials, set the two variables in a .env file before the first start:

```
$ cp .env.example .env
$ docker compose up -d --build --wait
```

The account is inserted only when its email does not exist yet, so on a database already started once a new password has no effect and a new email adds a second librarian. In that case run docker compose down -v first, or change the password with the Forgot password link. The librarian logs in from the same page as the members and then sees the desk, the history, the imports and the catalogue management in the menu.

### Import anomalies

The seed never stops on a bad row: every anomaly is logged with the level warn, with only the run, the kind and the line, and recorded in the collection importAnomalies, which keeps at most 10 000 anomalies per run, while the counters of the run stay exact, and every run has one document in importRuns with its counters. The librarian reads them in the Imports page of the web app, which lists the runs with their counters and, for each run, the anomalies of every kind, and the kinds are described in [chapter 4.10 of the technical design](docs/technical-design.md#410-importanomalies). The librarian can also upload a CSV file with the same columns as the seed file from the same page: the api stores the file, answers with the id of the run, and the worker imports it and records its counters and anomalies like the seed does. Only one import runs at a time, and the file is at most 5 MB. The operator without a browser session can read the same collections with mongosh. Example:

```
$ docker compose exec mongo mongosh library
> const run = db.importRuns.find().sort({ startedAt: -1 }).limit(1).next()
> run
> db.importAnomalies.aggregate([{ $match: { runId: run._id } }, { $group: { _id: "$kind", rows: { $sum: 1 } } }])
> db.importAnomalies.find({ runId: run._id, kind: "INVALID_ISBN" }).limit(20)
```

If the import fails before the stack is healthy the up command reports it, while a later failure shows the seed as exited in docker compose ps -a, with the error in docker compose logs seed. To import the CSV again run docker compose restart seed. Every run records its anomalies again under a new runId.

### Local development

The api and the web run outside Docker with the variables and the commands of the [chapter 9 of the getting started guide](docs/getting-started.md#9-run-api-and-web-outside-docker), where the api needs APP_BASE_URL=http://localhost:5173 for the dev server of the web, otherwise login and writes answer 403.

### Demo

The time-driven rules (hold expiry, reminders, late fees and purchase) can be seen in a few minutes by moving the business clock forward, as described in [docs/demo-time-travel.md](docs/demo-time-travel.md), which also lists the emails sent by the platform, while the guided demo of the other flows (search, hold, waitlist, pickup, return, wallet, import) is in the [chapter 6 of the getting started guide](docs/getting-started.md#6-guided-demo).

## How we worked and AI usage

The work started from a brainstorm on the brief, in order to list the rules it leaves open and the choices to make before writing any code. The answers went into the functional design, which fixes the business rules and the screens, and the open points closed there are the assumptions of the next chapter. Once the functional design was stable the technical design was built on it, with the architecture, the data model, the concurrency rules, the API, the security checklist, the tests and a delivery plan, where every choice was compared with its alternatives on cost, benefit, pros and cons, and from that point the code follows the two documents, so a disagreement between code and document stops the task and is reported instead of being fixed silently.

The technical design is then broken down in epics and tasks, kept small on purpose, so that the AI, applied as an executive assistant (Claude models and a Qwen 4 model running locally), works on one task at a time in a small context with very detailed instructions on what to do. Every task ends in its own pull request, reviewed personally by the owner of the repository and merged progressively on main, while unit, integration, BDD and full-stack smoke tests in CI check that a new version never breaks what was already working. [docs/ai-usage.md](docs/ai-usage.md) describes the process, the tests and the cases where an AI output was challenged, corrected or rejected during the review.
