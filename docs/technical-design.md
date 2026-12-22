# Technical Design - Book Library Platform

17th December 2026

Version 1.0

Authors:

Enrico Schintu

This document implements the [functional design](functional-design.md). Section numbers like F7.2 point to it.

Contents:

1. [Architecture](#1-architecture)
2. [Stack](#2-stack)
3. [Repository layout](#3-repository-layout)
4. [Data model](#4-data-model)
5. [Consistency and concurrency](#5-consistency-and-concurrency)
6. [Catalogue search at 100M references](#6-catalogue-search-at-100m-references)
7. [Time](#7-time)
8. [Jobs (worker)](#8-jobs-worker)
9. [Email delivery](#9-email-delivery)
10. [Security](#10-security)
11. [API](#11-api)
12. [Front-end](#12-front-end)
13. [Seed](#13-seed)
14. [Testing](#14-testing)
15. [Delivery plan](#15-delivery-plan)

---

## 1. Architecture

The solution is a single page application that talks to a stateless HTTP API backed by one MongoDB database, while a separate worker process runs the time-driven jobs and delivers the emails, reading its work from BullMQ queues on Redis. The logical view of the components is the following:

![Solution architecture](diagrams/solution-architecture.png)

The services of the solution are described in the following table:

| Service | Image | Role |
|---|---|---|
| mongo | mongo:9.0 (9.0.9, Ubuntu based) | Single-node replica set rs0. A replica set is required for multi-document transactions. |
| redis | redis:8.12-alpine (8.12.2, security release) | BullMQ queues only. Started with --maxmemory-policy noeviction --appendonly yes --appendfsync everysec, data in the named volume redis-data, healthcheck redis-cli ping. Internal only. |
| prepare-db | api image, node dist/prepare-database.js | Creates the indexes and upserts the librarian, then exits. It takes a few seconds, and the api and the worker start after it completes. |
| seed | api image, node dist/seed.js | Loads the CSV into the catalogue. It starts after prepare-db, runs in parallel with the api and the worker and nothing waits for it. When the import succeeds the container stays idle, because docker compose up --wait fails on an exited container that no service depends on; when the import fails the container exits with an error and --wait reports it when it fails before the stack is healthy; otherwise docker compose ps -a shows seed exited and its logs carry the error. |
| api | api/Dockerfile on node:26.15-alpine3.25 | Stateless HTTP API. Several instances can run side by side. |
| worker | api image, node dist/worker.js | BullMQ worker process for the queues emails and scheduled. It is safe to run it in several instances. |
| web | web/Dockerfile, build on node:26.15-alpine3.25, served by nginx:1.30-alpine | nginx serving the built SPA and proxying /api to the api, so the browser sees one origin. nginx 1.30.9 fixes six CVEs. |
| mailpit | axllent/mailpit:v1.35.1 | SMTP on 1025, web UI on 8025. |

We add Redis with BullMQ for the queues, because BullMQ is the queue the team already uses and it gives retries with backoff, job schedulers and concurrency off the shelf, instead of the claim, lock and backoff code that we would write by hand on MongoDB. MongoDB stays the source of truth and the only guarantee of "once", since the conditional updates, the unique keys and the outbox decide what happens while BullMQ is at-least-once and decides only when a handler runs. This means that a loss of the Redis data delays the work but never duplicates or loses an effect (section 9). Redis is used only for the queues, so there is no cache and there are no sessions in Redis, because a session is durable state with a server-side logout and it stays in MongoDB with one source of truth. The queues are only two, emails and scheduled, and there is no dashboard.

### 1.1 Infrastructure

The whole solution is started by Docker Compose, in order to run it with a single docker compose up command, and all the services join one compose network where they reach each other by service name. Example: the api contacts the database at the host mongo on port 27017, while the worker contacts Redis at the host redis on port 6379 and Mailpit at the host mailpit on port 1025.

![Infrastructure](diagrams/infrastructure.png)

Only two ports are published to the host, the web service at http://localhost:8080 (nginx listens on port 80 inside the container) and the Mailpit UI at http://localhost:8025. The api on port 3000, mongo on port 27017, redis on port 6379 and the Mailpit SMTP on port 1025 stay internal to the network, so the browser can reach the platform only passing through nginx, which serves the SPA and proxies the /api requests to the api. The replica set is initiated with the member host mongo:27017, a name that resolves only inside the compose network, so from the host machine is possible to inspect the data only by publishing the port, and in this case the connection string needs directConnection=true. The database files live in the named volume mongo-data and the queue data in the named volume redis-data, so the data survives the restart of the containers. Redis runs with the noeviction policy, because BullMQ breaks if Redis evicts its keys, and with the append-only file flushed every second.

The services start in a precise order, where first mongo starts and becomes healthy once the replica set rs0 is initiated, while redis starts and becomes healthy once redis-cli ping answers, and then prepare-db starts after mongo is healthy and has to complete successfully. Once prepare-db completes the api starts, and the worker starts after prepare-db and redis, while seed starts after prepare-db too and runs in parallel without anything waiting for it, so the catalogue fills a few seconds after the start. At the end web starts after the api is healthy, which Compose knows through the healthcheck that the api exposes on GET /api/v1/health. The api does not connect to Redis, because the API writes its emails to the MongoDB outbox and the worker moves them to the queue (section 9), and for this reason only the worker waits for redis.

The configuration is passed through a .env file read by Compose, and the variables are the following:

- MONGO_URL: connection string of the mongo service, with the replica set rs0
- REDIS_URL: connection string of the redis service, used by the worker
- LIBRARIAN_EMAIL: email of the librarian created by prepare-db
- LIBRARIAN_PASSWORD: password of the librarian created by prepare-db
- PAYMENT_WEBHOOK_SECRET: shared secret that signs the payment callback (section 10)
- APP_BASE_URL: public address of the platform, used to build the links in the emails (section 10)
- SMTP_HOST: host of the SMTP server, mailpit locally
- SMTP_PORT: port of the SMTP server, 1025 locally
- SMTP_REQUIRE_TLS: refuse to send without STARTTLS, true by default, false locally for Mailpit
- FEATURE_TIME_TRAVEL: mounts the dev clock routes and shortens the time-driven jobs to 10 s (section 7.2), default false, true in the local docker-compose.yml
- FEATURE_API_DOCS: serves the OpenAPI document at GET /api/v1/openapi.json (section 11), default false
- TRUST_PROXY_HOPS: number of proxies in front of the api, passed to the trust proxy setting of Express, default 1

Example:

```
MONGO_URL=mongodb://mongo:27017/library?replicaSet=rs0
REDIS_URL=redis://redis:6379
LIBRARIAN_EMAIL=librarian@library.local
LIBRARIAN_PASSWORD=change-me
PAYMENT_WEBHOOK_SECRET=local-payment-webhook-secret
APP_BASE_URL=http://localhost:8080
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_REQUIRE_TLS=false
FEATURE_TIME_TRAVEL=false
TRUST_PROXY_HOPS=1
```

The payment provider has no container, since it is simulated by the api itself through the /mock-provider routes, which call the payment callback of the api (section 11). Locally the browser talks plain HTTP to localhost, while in production TLS terminates in front of web and the session cookie gets the Secure flag (section 10).

Since the api sees every request coming from nginx, nginx sets the headers X-Forwarded-For with $proxy_add_x_forwarded_for and X-Forwarded-Proto with $scheme, and the api calls app.set("trust proxy", TRUST_PROXY_HOPS) in order to read the client address and the protocol from them. Without this setting every request would carry the address of nginx, so the rate limits of section 10 would become a single counter shared by all the users, while trusting more hops than the real ones would let a client forge its own address. The value is the number of proxies in front of the api, which is 1 in the compose setup and grows by one when a TLS terminator is added in front of web in production, so it is read from TRUST_PROXY_HOPS with a default of 1. The SPA files are served by nginx and not by the api, so helmet does not cover them, and for this reason nginx adds its own headers to the SPA responses, as in the next example:

```
add_header Content-Security-Policy "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
```

The containers start node directly in the exec form of CMD, not through npm, so the SIGTERM sent by docker compose stop reaches the process. On SIGTERM the api calls server.close(), which stops accepting new connections and waits for the requests in progress, and once it completes it calls mongoose.disconnect() and exits, while the worker closes its BullMQ workers first, so the jobs in progress end, and then the queues and the connections to Redis and MongoDB. Both processes finish well inside the default grace period of 10 seconds of Compose, and if a step hangs the process exits anyway after a timeout of 8 seconds. An uncaughtException or an unhandledRejection is logged at the fatal level and starts the same shutdown, which then exits with code 1, also when the error arrives during a shutdown already in progress, because after such an error the state of the process cannot be trusted and Compose restarts the container. The http server of the api sets headersTimeout to 10 seconds and requestTimeout to 30 seconds, so a client that sends its headers or its body very slowly cannot hold a connection open forever.

Every request of the api carries a request id, which pino-http writes in each log line of the request and the api returns in the X-Request-Id header. nginx sets X-Request-Id to its own $request_id on every proxied request, so the id is generated at the edge. The api keeps an incoming id only when it matches ^[A-Za-z0-9-]{1,64}$ and otherwise generates a random UUID, so a client cannot write arbitrary text in the logs through this header.

## 2. Stack

We use the latest stable versions, pinned to releases without known CVEs at the time of writing, and the choices are the following:

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node.js 26 (Active LTS), TypeScript ~6.0 strict | Brief. TypeScript 7 is not used yet, because typescript-eslint and ts-jest do not support it. |
| HTTP | Express ^5.3, with npm overrides forcing body-parser >=2.4.0 | Brief, native async error handling. The override closes GHSA-27r3-jxmh-p828. |
| Database | MongoDB 9.0 with Mongoose ^9.13 (9.12.2 is the minimum safe version) | Team stack. autoIndex is false and prepare-db creates the indexes. Transactions go through connection.transaction(), which retries on transient errors and resets the document state. Reads use lean(). |
| Validation | Zod ^4.6 | One schema per request body and query, inferred types. |
| Dates | Temporal (native in Node 26), wrapped in shared/brussels-time.ts | Brussels calendar days across DST. It is the only file that touches Temporal, so if TypeScript 6 lacks the Temporal types at scaffold time Luxon ^3.7 replaces it in one file. |
| Queues | BullMQ ^6.7, ioredis ^6.2, Redis 8.12 | Retries, backoff, job schedulers (section 1). BullMQ 6 removed the legacy repeatable API, so the jobs use upsertJobScheduler. |
| Passwords | Node crypto.argon2 with argon2id (native since Node 24.7) | First choice of the OWASP password storage guidance, memory-hard, no native build in Docker. scrypt is not used, because the OWASP minimum (N=2^17) is above the 32 MiB that crypto.scrypt accepts by default. |
| Email | nodemailer ^10.6 over SMTP | Mailpit locally, any SMTP in production. |
| Logging | pino ^10, pino-http ^11 | Structured JSON logs, with the secrets redacted (section 10). |
| Seed parsing | csv-parse ^7, entities ^9 (decodeHTML) | Streaming CSV, HTML entities of the sample decoded with a maintained library. |
| HTTP hardening | helmet ^9, express-rate-limit ^8.7 | Security headers, rate limits on the auth routes and on account deletion. |
| Front-end | React ^19.3, Vite ^8.4, @vitejs/plugin-react ^6, react-router ^8.5 (package react-router), @tanstack/react-query ^5 | Query handles caching, cancellation of stale requests and refetch after mutations, which is the state handling the brief looks at. The Vite dev server is never exposed (CVE-2026-140097): compose serves the build through nginx. |
| Styling | Tailwind ^4.3 with @tailwindcss/vite | Replaces Pico.css. Utility classes in the components, no CSS files to maintain and no runtime. |
| Tests (api) | Jest ^30, ts-jest ^29.4 on CommonJS, supertest ^7.3, mongodb-memory-server ^12 with MONGOMS_VERSION=9.0.9 and MongoMemoryReplSet, fast-check ^4.11, @cucumber/cucumber ^13.3 with tsx | Real Mongo transactions in tests. CommonJS because ESM in Jest is still experimental. fast-check 4.11 instead of the just released 5, lower risk. Cucumber instead of jest-cucumber, which is not maintained since 2024. |
| Tests (web) | Vitest ^5.1, @testing-library/react ^16 | Same config as the Vite build. |
| Lint | eslint ^10 flat config, typescript-eslint ^8.76 | One config for api and web. |
| CI | GitHub Actions | Lint, type check, tests, build and npm audit on every pull request. |

## 3. Repository layout

The api follows a light version of DDD, where the full layering is used only where the business logics live, in circulation and wallet. The other modules (auth, accounts, catalogue, notifications) are flat, because they are mostly CRUD and a domain layer would add files without adding rules. The repository is organised as the following tree:

```
api/
  src/
    app.ts, server.ts, worker.ts, prepare-database.ts, seed.ts      entry points
    config/          env parsing (Zod)
    shared/          db, clocks, errors, http helpers, queue port, brussels-time
      domain/        value objects Money and BrusselsDay
    modules/
      auth/          sign-up, login, sessions, password reset
      accounts/      account deletion
      catalogue/     references, CatalogueSearch port and prefix index adapter, normalisation
      circulation/
        domain/          Borrowing, WaitlistEntry, eligibility, domain events
        application/     commands (hold, cancel, pickup, return, join, leave, serve) and queries
        infrastructure/  Mongoose repositories, outbox publisher
        http/            Express routes, Zod schemas
      wallet/
        domain/          accruedLateFee, purchase rule, domain events
        application/     reconcileLateFees, top-up, payment callback, wallet queries
        infrastructure/  Mongoose repositories
        http/            Express routes, Zod schemas
      notifications/ outbox relay, email worker, templates
      imports/       routes over the import runs and anomalies, the upload of a file, the lock and the upload storage
      dev/           time travel routes, mounted only with FEATURE_TIME_TRAVEL
    jobs/            job schedulers and their handlers
  features/          Gherkin scenarios and step definitions (section 14)
  test/
web/
  src/
    api/             typed client, query keys
    features/        auth, catalogue, loans, wallet, account, librarian
    components/
docs/
  functional-design.md, technical-design.md, diagrams/
  ai-usage.md        added with the implementation
docker-compose.yml
.github/workflows/ci.yml
```

In the flat modules each folder has the file routes.ts (HTTP), service.ts (rules, transactions), repository.ts (queries) and schemas.ts (Zod). In circulation and wallet the domain folder holds pure functions and types with no Mongoose import, while the application folder separates the command services, which open the transactions, from the query services, which only read. Every source file with logic stays under 180 lines, so a module grows by adding files split by responsibility, not lines. An import of a file in the same folder is relative (./), while every other import of the code of the workspace uses the alias #src/, which in api is a subpath import of package.json (the condition development points to src for tests and dev, the default to dist for the runtime) and in web is an alias of Vite and of the tsconfig.

The domain events are HoldPlaced, HoldCancelled, HoldExpired, LoanStarted, LoanReturned, LoanPurchased, DueSoon, Overdue, WaitlistCancelled and PasswordResetRequested, and the command services write them to the outbox in the same transaction as the change, while the email handlers consume them (section 9). There is no event sourcing and there is no separate read database, since the documents stay the state and the events are only the way to send the emails.
![API structure](diagrams/backend-modules.png)

## 4. Data model

Money is stored as integer euro cents everywhere, instants are stored as UTC Date and Brussels calendar days as YYYY-MM-DD strings. Mongoose runs with autoIndex false, so every index below is created by prepare-db.

![Data model](diagrams/data-model.png)

### 4.1 users

```ts
{
  _id: ObjectId,
  role: "MEMBER" | "LIBRARIAN",
  email: string | null,          // lowercase; null once deleted
  passwordHash: string | null,   // $argon2id$v=19$m=19456,t=2,p=1$salt$hash
  balanceCents: number,          // members only, cached sum of wallet transactions
  commitments: number,           // members only, active holds + active loans
  waitlistJoins: number,         // members only, +1 on every waitlist join (5.5)
  deletedAt: Date | null,
  createdAt: Date
}
```

The collection has the index { email: 1 }, unique and partial on email of type string. The fields balanceCents and commitments live on the user in order to enforce the limit of 3 and the €3 balance rule atomically with one conditional findOneAndUpdate (5.1).

### 4.2 sessions and passwordResets

```ts
sessions:       { _id, tokenHash, userId, expiresAt, lastSeenAt, createdAt }
passwordResets: { _id, tokenHash, userId, expiresAt, usedAt: Date | null }
```

The browser holds a random 32-byte token and the database holds only its SHA-256, so a database leak does not leak sessions. The field expiresAt is real time, not business time (section 7.1), and each refresh sets it to the earlier of lastSeenAt + 7 days and createdAt + 30 days, so a session in constant use still ends 30 days after the login. The indexes are { tokenHash: 1 } unique, { expiresAt: 1 } TTL (expireAfterSeconds: 0) and { userId: 1 }.

### 4.3 references

```ts
{
  _id: ObjectId,
  isbn: string,                  // unique, uppercase X
  title: string, author: string, publisher: string | null,
  year: number | null,
  retailPriceCents: number,      // default 2000
  copies: number,                // default 4
  committed: number,             // active holds + active loans on this reference
  waitingCount: number,          // WAITING entries on this reference
  titleNorm: string, authorNorm: string,
  titlePrefixes: string[],       // search keys, see 6
  authorPrefixes: string[],
  sortKey: string,               // first 40 chars of titleNorm + "\u0000" + isbn
  createdAt: Date, updatedAt: Date
}
```

Free copies are copies minus committed, and holding a copy is one conditional $inc on committed. The counter waitingCount lets the waitlist sweep find the references to serve without reading the waitlist (8), through the partial index { waitingCount: 1 } where waitingCount > 0.

### 4.4 borrowings

A hold and the loan it becomes are one document, because the loan is the continuation of the hold and both count as one commitment.

```ts
{
  _id: ObjectId,
  memberId: ObjectId, referenceId: ObjectId,
  isbn: string, title: string, author: string,       // snapshot, history survives a reference delete
  status: "HELD" | "ON_LOAN" | "RETURNED" | "PURCHASED" | "CANCELLED" | "EXPIRED",
  active: boolean,               // true for HELD and ON_LOAN
  source: "ONLINE" | "WAITLIST",
  heldAt: Date, holdExpiresAt: Date,
  pickedUpAt: Date | null, dueDate: string | null,   // Brussels YYYY-MM-DD
  closedAt: Date | null,
  retailPriceCents: number | null,                   // frozen at pickup
  purchaseDay: string | null,    // Brussels YYYY-MM-DD, set at pickup
  lateDaysPosted: number, lateFeesCents: number,
  dueSoonQueued: boolean, overdueQueued: boolean
}
```

The snapshot isbn, title and author is written when the hold is placed. The price and purchaseDay are written at pickup, where purchaseDay = addDays(dueDate, ceil(retailPriceCents / 20)) is the day the late fees reach the price (F8.4). The indexes of the collection are the following:

| Index | Purpose |
|---|---|
| { memberId: 1, referenceId: 1 } unique, partial { active: true } | Never two copies of the same reference, enforced by the database |
| { status: 1, holdExpiresAt: 1 } | Hold expiry job |
| { status: 1, dueDate: 1 } | Late fees and reminders |
| { status: 1, purchaseDay: 1 } | Purchase job |
| { memberId: 1, heldAt: -1, _id: -1 } | Member history |
| { referenceId: 1, status: 1 } | Desk and librarian history |
| { heldAt: -1, _id: -1 } | Librarian history without filters |

### 4.5 waitlist

```ts
{
  _id, referenceId, memberId,
  isbn: string, title: string, author: string,       // snapshot, history survives a reference delete
  status: "WAITING" | "PROMOTED" | "LEFT" | "CANCELLED", joinedAt, closedAt
}
```

The snapshot is written when the member joins, like in the borrowings, so the history line of a CANCELLED entry and the WaitlistCancelled email still have a title after the reference is deleted.

The indexes of the collection are the following:

- { referenceId: 1, memberId: 1 } unique, partial { status: "WAITING" }
- { referenceId: 1, status: 1, joinedAt: 1, _id: 1 } for the queue order
- { memberId: 1, status: 1 }

### 4.6 walletTransactions and payments

```ts
walletTransactions: {
  _id, memberId,
  type: "TOP_UP" | "HOLD_FEE" | "HOLD_FEE_REFUND" | "LATE_FEE" | "ACCOUNT_CLOSURE",
  amountCents: number,           // signed
  balanceAfterCents: number,
  idempotencyKey: string,        // unique
  cause: { kind: "PAYMENT" | "BORROWING" | "USER", id: string, day?: string },
  createdAt: Date
}
payments: { _id, paymentId, memberId, amountCents, status: "PENDING" | "SUCCEEDED" | "ORPHANED", createdAt, succeededAt }
```

The idempotency keys are the following:

```
topup:{paymentId}
hold-fee:{borrowingId}
hold-refund:{borrowingId}
late-fee:{borrowingId}:{YYYY-MM-DD}
closure:{userId}
```

The indexes are { idempotencyKey: 1 } unique, { memberId: 1, createdAt: -1 } and payments.{ paymentId: 1 } unique, where the unique index on idempotencyKey makes every charge happen at most once, whoever retries it. A payment becomes ORPHANED when its callback arrives after the member deleted the account, so the amount is not credited and an error log asks for a manual refund (5.6). The collection walletTransactions is append-only, since the repository of the wallet module exposes only insert and read operations, so no code path updates or deletes a transaction and a correction is a new transaction with opposite sign, example: HOLD_FEE_REFUND for a cancelled hold. The field balanceCents on the user is a cache of the sum of the transactions, updated in the same transaction as the insert, while the ledger is the source of truth, so if the two ever differ the ledger wins and the cache is rebuilt from it.

### 4.7 emailOutbox

```ts
{
  _id, eventKey: string,         // unique, ex: "hold-ready:{borrowingId}"
  event: string,                 // domain event, ex: "HoldPlaced"
  userId, to, template, data,
  status: "PENDING" | "QUEUED" | "SENT" | "FAILED" | "DROPPED",
  enqueuedAt: Date | null, claimedUntil: Date | null,
  lastError: string | null,
  createdAt, sentAt
}
```

The attempts and the backoff live in BullMQ, so the row keeps only the delivery state (9), while claimedUntil is the lease that a worker takes before the send. The indexes are { eventKey: 1 } unique, { status: 1, enqueuedAt: 1 } for the re-add of the stale QUEUED rows and { status: 1, _id: 1 } for the relay, which reads the PENDING rows in order of creation.

The data of PasswordResetRequested holds resetUrl, because the token is in clear only in the email. The field stays in the row until the delivery and it is erased when the row becomes SENT, DROPPED or FAILED (10).

### 4.8 settings

```ts
{ _id: "clock", offsetMs: number }
```

The collection holds one document with the time travel offset (7.2). The document exists only when the feature is enabled.

### 4.9 importRuns

```ts
{
  _id: ObjectId,                 // runId, generated by the seed or by the upload route
  source: "seed" | "upload",
  startedAt: Date,               // the same value written as createdAt on the references of the run
  finishedAt: Date | null,
  status: "RUNNING" | "COMPLETED" | "ABORTED",
  recordsRead: number,           // parsed records + skipped (malformed) records
  inserted: number, existing: number, skipped: number,
  anomaliesByKind: { [kind: string]: number }
}
```

The seed inserts the document with status RUNNING before the first row and updates it at the end of every path, success or error, so a document that stays RUNNING belongs to a crashed run. Both writes are best effort: a failure is logged with the level error and it never stops the import and never hides the original error. The index is { startedAt: -1 }, since the operator reads the latest run first. The list endpoint sorts by startedAt and then by _id, and the tie on _id is resolved in memory, which is fine because the runs are few (one per seed or upload). The screen stops refreshing a run that is still RUNNING one hour after its start. Every run adds its own document and nothing updates or deletes the old ones. The collection is read through the librarian endpoints GET /imports and GET /imports/:runId (section 11) and the screen S14 of the functional design, and the person who runs the platform can still read it from mongosh. The api only reads it, and the seed and the import job of the worker (4.11) are the writers.

### 4.10 importAnomalies

```ts
{
  _id: ObjectId,
  runId: ObjectId,               // importRuns._id
  kind: string,                  // see the next list
  rowId: string | null,          // the first unnamed column of the file, null if the record was not parsed
  line: number,                  // line of the file where the record starts, 0 for IMPORT_ABORTED
  isbn: string | null,           // the raw id column, null if the record was not parsed
  detail: string | null,
  createdAt: Date
}
```

The collection is insert only and its index is { runId: 1, kind: 1, _id: 1 }, so the anomalies of a run grouped by kind and the pages of one kind in the order of _id come from the index. The anomalies endpoint filters on runId and kind and pages with a cursor on _id, 50 per page. The kinds are the following:

- INVALID_ISBN, EMPTY_TITLE, EMPTY_AUTHOR: the row is skipped, and the first failing check in this order wins
- DUPLICATE_IN_FILE: the row is skipped because its normalised isbn was already accepted in the run, ex: 002542730X and 002542730x, and the detail holds the normalised isbn
- MALFORMED_ROW: the parser could not read the record, so it is skipped and the detail holds the parser message and the span of lines. A record over 65 536 bytes (the parser option max_record_size) is not skipped: the parser drops the rest of its chunk after that error, so the read fails and the run ends as IMPORT_ABORTED, which is better than a silent loss of rows
- WRITE_FAILED: the database refused the write of that row, the detail is the fixed text "The batch could not be written", and the other rows go on. The error code and message of the database are logged once per batch with the level error, and they are never stored
- INVALID_YEAR: the row is loaded with year null because the year is not a whole number from 1000 to the current year in Brussels, and the detail holds the raw value. An empty year or 0 is the unknown year of the functional design and it is not an anomaly
- IMPORT_ABORTED: the run ended with an error, ex: the file is not readable or the database is not reachable, and the detail is the fixed text "The import stopped on an internal error". The original error is logged with the level error and it is never stored

Three rules keep the collection and the logs small and free of file content. The rowId, the isbn and the detail are cut to 200 characters when they are stored. A run stores at most 10 000 anomalies: the anomaliesByKind counters of the run stay exact, while the anomalies past the cap are counted but neither inserted nor logged. Every stored anomaly is logged with the level warn and only the fields runId, kind and line, so a hostile file cannot put its text in the logs.

A reference that already exists from a previous run is not an anomaly, it is counted in existing.

### 4.11 importUploads and importLocks

```ts
importUploads: { _id: ObjectId, csv: Buffer, createdAt: Date }   // _id is the runId
importLocks:   { _id: "catalogue", runId: ObjectId, lockedUntil: Date }
```

The route POST /imports does not parse the file. It reads the raw body (at most 5 MB) and, in one transaction, takes the lock and inserts the file in importUploads, then it enqueues the job catalogue-import on the queue scheduled with the jobId catalogue-import-<runId> and the payload { runId }, so the file never travels through Redis. The index of importUploads is { createdAt: 1 } with expireAfterSeconds 86400, a safety net for a job that never ran, since the worker deletes the document at the end of every path.

The collection importLocks holds one document and makes the imports run one at a time, whatever their source. The api takes it with findOneAndUpdate({ _id: "catalogue", lockedUntil: { $lt: now } }, { $set: { runId, lockedUntil: now + 30 min } }, { upsert: true }). When the lock is held and not expired the filter does not match, the upsert tries to insert the same _id and the duplicate key error (E11000) means that an import is running, so the route answers 409 IMPORT_IN_PROGRESS with details { runId } of the holder. The lease uses the real clock, because it is an operational limit and not a business rule, and it lets a crashed worker free the lock after 30 minutes. The worker deletes the lock, with the filter on its own runId, and the upload at the end of every path, so an expired lease taken by another run is never released by mistake. The seed does not take the lock, since it runs once before the platform is used.

At the start of the job the worker renews the lease with updateOne({ _id: "catalogue", runId }, { $set: { lockedUntil: now + 30 min } }), on the real clock. When nothing matches, the lease was lost and another import may hold the lock, so the worker logs a warning, deletes the upload and returns without importing. The lease is not renewed again during the run, because a file of 5 MB is imported in seconds, far below the 30 minutes.

The attempts of the job catalogue-import are 1: a failed run is closed as ABORTED with its anomaly IMPORT_ABORTED, and the librarian uploads the file again.

## 5. Consistency and concurrency

### 5.1 Placing a hold (F7.2)

The hold is placed in one transaction (connection.transaction), retried on transient errors and write conflicts, and the steps are the following:

1. The late fees of the member's active loans are reconciled with reconcileLateFees (8.1), so the balance checked in the next step is the real one and not the one of the last job run.
2. The user is updated with a conditional findOneAndUpdate. If nothing matches, we read the user once in order to return the precise error: LIMIT_REACHED for 3 commitments, BALANCE_TOO_LOW for a negative balance or one under €3.00, with a message that tells the two cases apart.

```js
users.findOneAndUpdate(
  { _id, role: "MEMBER", commitments: { $lt: 3 }, balanceCents: { $gte: 300 } },
  { $inc: { commitments: 1, balanceCents: -300 } })
```

3. The reference is updated with a conditional findOneAndUpdate. If nothing matches the error is NO_COPY_AVAILABLE.

```js
references.findOneAndUpdate(
  { _id, $expr: { $lt: ["$committed", "$copies"] } },
  { $inc: { committed: 1 } })
```

4. The borrowing is inserted with status HELD, the snapshot of the reference and holdExpiresAt set to now + 48h. A duplicate key on the partial unique index gives the error ALREADY_HAS_REFERENCE.
5. The HOLD_FEE transaction is inserted, with balanceAfterCents taken from step 2.
6. The WAITING entry of the member on that reference is closed, if there is one, and waitingCount of the reference is decreased by 1.
7. The HoldPlaced event is written to the outbox with the key hold-ready:{borrowingId}.

Any failure aborts the whole transaction, so there is no half-charged member and no leaked copy. If two members race for the last copy they both reach step 3, where MongoDB serialises the writes on the reference document, so one transaction commits while the other retries, finds no copy and fails cleanly. Step 1 makes the transaction bigger, but the member has at most 3 active loans and usually 0 or 1 of them is late, so in the common case the step is one read and nothing else. In the worst case the step is three insertMany and one $inc on the user, which stays far from the limits of a MongoDB transaction.

![Place a hold](diagrams/hold-flow.png)

### 5.2 Releasing a copy and serving the waitlist (F7.3, F7.4, F7.5, F7.7)

Cancel, expiry and return share the function releaseCopy(borrowing, newStatus), executed inside a transaction, which first changes the status with a conditional update, like in the next example:

```js
borrowings.updateOne(
  { _id, status: <expected> },
  { $set: { status: newStatus, active: false, closedAt } })
```

If modifiedCount is 0 then another request or another instance already did it, so the function stops and nothing else happens, and this guard is what makes the jobs safe on several instances. The cancel adds the expiry to the filter:

```js
{ _id, status: "HELD", holdExpiresAt: { $gt: now } }
```

A hold past its expiry can never be cancelled with a refund, even before the expiry job runs, and the API answers HOLD_EXPIRED. The filter is disjoint with the one of the expiry job, like the pickup in 5.3. Then the reference gets $inc: { committed: -1 } and the member gets $inc: { commitments: -1 }, plus the refund or the fees of that transition, while the return runs reconcileLateFees first (8.1).

At the end the function serveWaitlist(referenceId) reads the WAITING entries in joinedAt, _id order, in batches of 20, and for each entry it runs reconcileLateFees for that member and then the steps 2-7 of 5.1 with source WAITLIST, which also mark the entry PROMOTED and decrease waitingCount. The first success ends the loop while the failures (member not eligible) leave the entry in place, and if a batch is exhausted the function reads the next one, until a member is served or the list ends. If nobody is eligible the copy stays free. Raising copies on a reference also calls serveWaitlist once per new free copy. The waitlist sweep job (8) calls it again for the references with waiting members and a free copy, so a member who becomes eligible later (ex: after a top-up) is served without waiting for the next return.

The loop runs inside the release transaction, so the copy is never visible as free while an eligible member waits. A long list of ineligible members makes the transaction longer, because every candidate costs a read and possibly a reconcile. If this becomes a problem we should probably move serveWaitlist to its own transaction, triggered by the release and backed by the sweep.

### 5.3 Pickup and expiry race (F7.4, F7.6)

The pickup updates the borrowing with the following filter:

```js
{ _id, status: "HELD", holdExpiresAt: { $gt: now } }
```

A hold past its expiry can never be collected, whether or not the expiry job has run, and the expiry job uses the following filter:

```js
{ status: "HELD", holdExpiresAt: { $lte: now } }
```

The two filters are disjoint, so the two never both succeed. The pickup also writes dueDate, retailPriceCents and purchaseDay.

### 5.4 Librarian edits (F6.2)

When the librarian lowers the copies the api runs updateOne({ _id, committed: { $lte: newCopies } }, { $set: { copies: newCopies } }). The delete runs in a transaction, where first deleteOne({ _id, committed: 0 }) removes the reference and then the waitlist entries of the reference become CANCELLED and a WaitlistCancelled event is written for each of them. The borrowings of a deleted reference keep their snapshot, so the history still shows isbn, title and author.

### 5.5 Joining and leaving the waitlist (F7.5)

Joining runs in a transaction, where first the reference is updated only if it has no free copy:

```js
references.findOneAndUpdate(
  { _id, $expr: { $gte: ["$committed", "$copies"] } },
  { $inc: { waitingCount: 1 } })
```

If nothing matches the error is COPY_AVAILABLE, and the member should place a hold instead. Then the WAITING entry is inserted, where a duplicate key on the partial unique index gives the error ALREADY_WAITING and an active borrowing of the same member on the reference gives ALREADY_HAS_REFERENCE.

The join and the release both write the reference document, which means that a concurrent join and release cause a write conflict and one of the two retries with fresh data. If the release commits first the join finds a free copy and answers COPY_AVAILABLE, while if the join commits first the release finds the new entry and serves it, so a member can never be left waiting while a copy is free. In the same way the join first increments waitlistJoins on the user, with the filter { _id, role: "MEMBER", deletedAt: null }, so that a join and an account deletion (5.6) write the same document and conflict: if the deletion commits first the join answers UNAUTHENTICATED, while if the join commits first the retried deletion finds the new entry and closes it as LEFT. The write must change the document, because an $inc of 0 does not cause a write conflict. Leaving sets the entry to LEFT and decreases waitingCount by 1, in one transaction.

### 5.6 Account deletion (F5.5)

The deletion runs in a transaction, where the user is updated with the following conditional update, which returns the document before the change because the ACCOUNT_CLOSURE transaction needs the balance that is forfeited:

```js
users.findOneAndUpdate(
  { _id, role: "MEMBER", commitments: 0, balanceCents: { $gte: 0 }, deletedAt: null },
  { $set: { email: null, passwordHash: null, deletedAt: now, balanceCents: 0 } },
  { returnDocument: "before", session })
```

If nothing matches we read the user once in order to return the precise error (active hold or loan, negative balance). In the same transaction the sessions are deleted, every WAITING entry becomes LEFT with waitingCount -1 on its reference and the ACCOUNT_CLOSURE transaction records the forfeited balance. A hold placed at the same moment writes the same user document, so the two conflict and one retries, which means that either the hold wins and the deletion finds commitments 1, or the deletion wins and the hold finds no member. A payment callback that arrives for a deleted member marks the payment ORPHANED, logs an error and credits nothing (4.6).

## 6. Catalogue search at 100M references

### 6.1 The problem

At 100M documents any query that scans documents is too slow, like an unanchored $regex, skip pagination or an index range followed by an in-memory sort of millions of matches. Mongo $text does not match prefixes, so it cannot serve search-as-you-type. The search sits behind the port CatalogueSearch, an interface with one method that takes the filters and the cursor and returns a page. The routes and the screens depend on the port, so the engine can be swapped without changing the API contract (6.4).

### 6.2 Prefix keys

At write time each title and author is normalised (NFKD, accents removed, lowercase, punctuation to spaces) and split into words. The stop-words are removed and the list is fixed, so that the seed, the search and the tests behave the same way. The list is the following:

- English: the, of, and, an, to, in, on, for, at, by, with, from
- French: de, du, des, la, le, les, et, un, une
- German: der, die, das, den, dem, und, ein, eine
- Dutch: het, een, en, van
- Italian and Spanish: il, lo, gli, el, los, las, di, del

The words of one letter are already ignored by the rule of 2 characters, so they are not in the list. For every remaining word every prefix from 2 to 10 characters is stored in titlePrefixes or authorPrefixes, like in the next example:

```
"The Harry Potter" -> ["ha","har","harr","harry","po","pot","pott","potte","potter"]
```

The query removes the same stop-words from every word, the last typed one included, as the functional design says (6.3), so a search made only of stop-words is an empty filter. The cost is that "theory" starts to filter at "theo" and not at "the", while the gain is that the results never disappear while the member is typing "lord of the". Removing them makes the index smaller and the worst case better, because the most common words are also the least selective, and if no word remains the API answers with the error REFINE_SEARCH, unless a year range is given. A typed prefix becomes an equality match on a multikey index and equality keeps the index order of the next field, which is used by the following indexes:

| Index | Serves |
|---|---|
| { titlePrefixes: 1, sortKey: 1 } | title, with or without author and year |
| { authorPrefixes: 1, sortKey: 1 } | author only, with or without year |
| { year: 1, sortKey: 1 } | year range only |
| { year: -1, sortKey: 1 } | latest publications |

The sortKey is copied into every prefix entry of the index, so it is kept short, with the first 40 characters of titleNorm and then the isbn as tie-breaker.

The latest publications (F6.3) are not a search and they do not go through the query plan above: the query filters the references with a year different from null, sorts by year descending then sortKey ascending and reads the first 20 from the index { year: -1, sortKey: 1 }. The index has the descending year because the year range index is ascending in both fields, and a sort that mixes the two directions would not use it. Like the search, the query uses hint on that index and maxTimeMS of 2000 ms, it reads at most 20 documents of the index and it has no cursor. When the maxTimeMS expires the query answers 500 INTERNAL_ERROR and it is not mapped to REFINE_SEARCH, because there is no filter to refine.

### 6.3 Query plan

One typed word is the equality that bounds the multikey index, while the other words become filters checked on each document. The planner picks the bounding word among the typed words and it does not always pick the longest one, as the measured plans below show. The query uses hint on the matching index in order to keep the planner from picking another plan, and the query for title = "harr pot" and author = "rowl" is the following:

```js
{
  $and: [
    { titlePrefixes: "harr" },               // word that drives the index bounds
    { titlePrefixes: "pot" },                // filter
    { authorPrefixes: "rowl" }               // filter
  ],
  sortKey: { $gt: cursor }                   // keyset pagination
}
hint { titlePrefixes: 1, sortKey: 1 }, sort { sortKey: 1 }, limit 21
```

MongoDB walks titlePrefixes = "harr" in sortKey order, checks the other conditions on each document and stops after 21 matches, where the 21st row tells if there is a next page, so the cost is the matches it reads and not the size of the collection. Words longer than 10 characters use their 10-character prefix in the index plus an anchored check on titleNorm for the full word. A local load script, not part of the repository, loaded 1M synthetic references on MongoDB 9.0.9, with titles of 2 to 6 words and authors of 2 or 3 words drawn from Zipf vocabularies of 50,000 and 20,000 words, and ran explain("executionStats") of the typical queries through buildSearchQuery. The load took 63 s and the build of the indexes after the load took 156 s. The measured plans are the following:

| Query | Index bounds on | totalKeysExamined | totalDocsExamined | nReturned | ms |
|---|---|---|---|---|---|
| one rare word | the word | 12 | 12 | 12 | 3 |
| one common word | the word | 21 | 21 | 21 | 1 |
| title with author | the title word | 112 | 112 | 4 | 1 |
| title with year | the title word | 47 | 47 | 21 | 1 |
| author only | the author word | 19 | 19 | 19 | 2 |
| year only | year | 21 | 21 | 21 | 1 |
| second page of a title word | the title word | 21 | 21 | 21 | 1 |
| two common title words | the shorter word of the two | 745 | 745 | 21 | 16 |

The index bounds follow the word the planner chooses, which is the only word of a single word query and not always the longest one when there are several words on the same field: with the two words "mofinug fito" the planner put the bounds on fito, in both orders of the conditions, and it read 745 documents to return 21 in 16 ms, while with "sobujanehu komal" it put the bounds on komal and read 13 documents. We accept this behaviour of the planner, because every measured query stays far below the limit of 2000 ms of maxTimeMS. The title with author query read 112 documents, above the 105 of five pages, because its longest word matched 112 references and 4 of them had the author. Every other query read at most 47 documents, and none examined more than 745.

The index sizes at 1M references, with the indexes built after the load, are the following, and the projection to 100M is the same number of bytes per reference times 100M:

| Index | At 1M | Per reference | At 100M |
|---|---|---|---|
| { titlePrefixes: 1, sortKey: 1 } | 1.42 GiB | 1525 bytes | 142 GiB |
| { authorPrefixes: 1, sortKey: 1 } | 0.92 GiB | 987 bytes | 92 GiB |
| { year: 1, sortKey: 1 } | 52 MiB | 54 bytes | 5 GiB |
| isbn and _id | 24 MiB | 26 bytes | 2.4 GiB |
| Total | 2.41 GiB | 2592 bytes | 241 GiB |

The same load with the indexes in place before the inserts, which is how a growing collection builds them, gave 5858 bytes of index per reference (334 GiB for the title index, 198 GiB for the author index, 546 GiB in total at 100M) and took 1051 s to load with sequential batches, so 241 GiB is the floor and 546 GiB the estimate to plan for. The data of the 1M references is 1.03 GiB, 0.43 GiB on disk after compression, and 100M of them are sharded on a hashed _id. Year-only searches use { year: 1, sortKey: 1 } and are ordered by year, then title (F6.3), with year + sortKey as their cursor.

### 6.4 Limits and the production path

The worst case is several common words that rarely appear together, where the scan reads a lot of documents before finding 21 matches. A per-query maxTimeMS (2 s) bounds it and the API answers with the "refine your search" error.

The load script ran the query with a long common word plus a rare word on the 1M references, and it read 13 documents in 1 ms and returned 1, which turned out to be a best case and not the worst one. The worst plan the script measured is the one of two common words on the same field, where the bounds on one of them made the scan read 745 documents in 16 ms to find 21 matches. No measured query came near the limit of 2 s, and the limit stays the only bound of the worst case, because the plan of a query with several words on the same field depends on the planner and not on the order of the words.

The production path is MongoDB Search on the Community Edition (GA since 30th June 2026), where the process mongot syncs the collection through change streams and gives Lucene autocomplete with edgeGram, foldDiacritics, ranking and searchAfter pagination, as a second adapter of CatalogueSearch with the same API. The trade-off is that MongoDB Search is eventually consistent, and for this reason the book page keeps reading the availability from MongoDB, never from the search index. Elasticsearch or OpenSearch make sense only if the organisation already runs one of them, while a compose profile with mongodb-atlas-local, to show the production adapter locally, is a stretch goal and is not in scope.

### 6.5 Bulk ingestion

Loading the references is the slowest operation of the platform, and at 100M references it decides how long a new environment stays empty. Memory is the scarce resource of the target hosts, so the ingestion should get faster through bulk writes and parallelism and not through bigger memory settings, and for this reason the parameter maxIndexBuildMemoryUsageBytes and every other mongod memory setting stay at their defaults.

The comparison was measured with a local load script, not part of the repository, on a fresh mongod 9.0.9 for each repetition, on a host with 24 logical CPUs and 63 GiB of RAM. The measurements are capped at 5 minutes, so the samples are small and the ratios between the variants are the result, not the absolute times. The load path used 20,000 synthetic references and 1 repetition, with 2,000 references for the insertOne baseline extrapolated to 20,000. The seed path used the 9,999 valid rows of the real CSV file, 3 repetitions and the median, with the collection empty on the first run and full on the second one. The peak is the resident memory of mongod sampled every 250 ms, which includes the WiredTiger cache, so it compares the variants with each other and it is not a production figure.

The load path variants are the following:

| Variant | Time s | docs/s | Peak MB |
|---|---|---|---|
| insertOne per document (extrapolated) | 33.8 | 592 | 159 |
| insertMany ordered, sequential batches | 4.8 | 4198 | 343 |
| Model.insertMany with validation, sequential batches | 6.2 | 3221 | 341 |
| insertMany unordered, 4 concurrent batches | 2.7 | 7298 | 359 |
| insertMany unordered, 2 concurrent batches (sweep run) | 3.3 | 6133 | 353 |
| the same, indexes built after the load with syncAllIndexes | 3.3 | 6060 | 257 |
| the same, indexes built after the load with one createIndexes call | 3.7 | 5398 | 246 |

The rule was to take the fastest variant whose peak stays within 1.5x of the slowest bulk variant, and every bulk variant is inside that limit, so the choice for the load path is insertMany unordered with concurrent batches. A sweep of the concurrency over 1, 2, 4 and 8 batches gave 5.2, 3.3, 3.8 and 4.0 s with a peak between 334 and 353 MB, so two concurrent batches are enough and more of them only cost CPU and memory. The sweep and the choice are described here and they are not applied to a script of the repository, because the load of synthetic data is a local tool.

The index size column of the same measure is not reliable for the variants with the indexes in place, since the size was read before the data reached the disk, so this chapter refers to the figures measured on 1M references in the chapter 6.3: 2592 bytes of index per reference when the indexes are built after the load and 5858 bytes when they are kept during the load, which is 2.26 times more. Building the indexes after the load is the main saving of disk and of write time for a first load, but it is possible only on an empty collection that nobody queries yet, since the search queries hint the prefix indexes.

The seed path variants are the following:

| Variant | Run 1 s | Run 1 docs/s | Run 2 s | Peak MB | Contract kept |
|---|---|---|---|---|---|
| bulkWrite upsert, ordered, sequential batches (before) | 7.8 | 1286 | 2.7 | 213 | yes |
| the same, unordered | 4.7 | 2146 | 2.0 | 215 | yes |
| the same, unordered, 4 concurrent batches | 1.8 | 5562 | 0.9 | 217 | yes |
| insertMany on the unique isbn, 4 concurrent batches | 0.7 | 13395 | 0.4 | 221 | yes |

The rule for the seed was to adopt a variant that keeps the contract of the import (the inserted, existing and skipped counters), runs at least 2 times faster on the first run and keeps the peak within 1.5x of the current one. The unordered variant alone is 1.67 times faster and does not pass, while the unordered variant with 4 concurrent batches is 4.32 times faster with a peak 1.02 times the current one, so it is the one applied in import-references.ts. The insertMany variant is faster again and it passes the rule too, but it counts the existing references from the duplicate key errors of the unique index, so it stays the measured next step and not the applied one.

Inside one run the same isbn never reaches two batches, because the seed keeps the accepted isbns of the file in a set and records a second row with the same isbn as DUPLICATE_IN_FILE (chapter 13). The race remains between two runs that write at the same time, ex: two seed containers, and it does not need a retry in the code, because since MongoDB 4.2 an upsert that loses a duplicate key race on a unique index with an equality filter is retried by the server. This retry relies on the unique isbn index, which the prepare-db service creates before the seed runs (the race test creates it with syncAllIndexes). The test import-references-race.test.ts starts two runs over the same 4,000 rows at the same time and checks that the collection holds one document for each isbn, that the inserted counters of the two runs sum to 4,000 and so do the existing ones, and that no write failure is recorded. The set holds every accepted isbn of the run in memory, which is bounded by the file size (about 10,000 short strings for the seed), and a much larger file would need the database to detect the duplicates instead.

The real seed file gave 0.17 s and 123 MB for the prepare-database step, 5.30 s (1886 rows/s) and 214 MB for the CSV seed on an empty collection, and 2.63 s (3795 rows/s) and 215 MB for the second run. These three figures were measured with the sequential import of before the change, so the applied variant should take about a quarter of the time on the first run, as in the table above.

The advantages of the choice are the following:

- 4.3 times faster seed on the first run, with the same peak memory
- no change of the contract, since the upsert with $setOnInsert stays idempotent
- no external binary, with the same TypeScript normalisation and prefix keys of the application

The drawbacks are the following:

- unordered writes do not stop at the first error, so the seed waits for every batch in flight with Promise.allSettled and only then records the failed rows or rethrows the error of a failed batch
- concurrency costs CPU and a little memory, with a gain that stops after 2 or 4 batches
- the indexes after the load are possible only on an empty collection, so the live seed keeps them in place
- a reduced write concern, ex: w 1 without journal, loses the last writes on a crash, which is acceptable only for throwaway load data and never for the seed

The alternatives rejected are insertOne per document (12 times slower on the load path), Model.insertMany, which pays the validation and the casting of Mongoose for the same bulk write, mongoimport and mongorestore, which skip the normalisation and the prefix keys of the application, and a bigger maxIndexBuildMemoryUsageBytes, which trades speed for a memory that the target hosts do not have.

## 7. Time

### 7.1 Two clocks

The platform reads time from two clocks, where the first one is the BusinessClock, whose Clock.now() returns the system time plus the dev offset (7.2) and which every business rule uses (hold expiry, due dates, late days, reminders, purchase). The second one is the real time, used by sessions, reset tokens, TTL indexes and rate limits. The split is needed because a jump of 8 days ahead in business time would otherwise log everyone out, and the TTL index, which uses the real time of the database server, would disagree with the application. No rule calls new Date() directly, and the tests use a fake BusinessClock moved by hand.

### 7.2 Time travel

In order to show the time-driven rules in a demo, the api exposes the following routes, mounted only when FEATURE_TIME_TRAVEL=true:

```
POST /api/v1/dev/clock   { "advanceDays": 2 } or { "advanceHours": 49 }
GET  /api/v1/dev/clock   current offset and business time
```

The routes are librarian only and the flag is false by default in the api configuration and in .env.example, so they never exist in production, while the offset only moves forward and is stored in the settings document (4.8). The offset is read once per request and once per job run, so the api and the worker share the same business time. The local docker-compose.yml sets the flag to true by default, so a reviewer can try the time-driven rules with a plain docker compose up and a browser, and the api and the worker log a warning at their start. The clock can be moved from the Swagger UI page at /api/docs/, which nginx serves on the same origin of the web, so the session cookie of the librarian and the Origin header are sent by the browser as for the web.

When the flag is on the worker wraps its queue with withTimeTravelScheduleInterval, which caps every scheduler interval at 10 seconds, so hold expiry, waitlist sweep, reminders, late fees and purchase pick up a jump within about 10 seconds, while the outbox relay keeps its 2 seconds. With the flag off the intervals of the chapter 8 do not change. Since upsertJobScheduler with the same scheduler id replaces the interval, a restart with the other value of the flag is enough to switch between the two. An example of a demo is the following:

- +2 days: the hold expires, the hold-expired email lands in Mailpit
- +19 days after a pickup: the due-soon email
- +100 days after the due date: the late fees build up to the retail price and the loan becomes PURCHASED

### 7.3 Brussels days

The file shared/brussels-time.ts is the only file that touches Temporal (section 2), and it exposes the following functions:

```
brusselsDay(instant): string      // the YYYY-MM-DD of the instant in Europe/Brussels
addDays(day, n): string           // calendar arithmetic on PlainDate, DST-proof
lateDays(dueDate, instant) = max(0, daysBetween(dueDate, brusselsDay(instant)))
```

Example: a book due on 2026-03-10 is 1 day late from 2026-03-11T00:00 Brussels time onward. The due date at pickup is addDays(brusselsDay(pickedUpAt), 21).

## 8. Jobs (worker)

The catalogue import of an upload is the only job that is not a scheduler: the api enqueues it on the queue scheduled when the librarian uploads a file, with the run id as job id and a single attempt (section 4.11). All the other jobs are BullMQ job schedulers on the queue scheduled, created at worker start with queue.upsertJobScheduler and an every interval, and we never use a cron at a fixed time, because a fixed-time job misses its days after a crash or a time jump. Each run is a catch-up query "everything due up to now", idempotent through the conditional updates of section 5, so while BullMQ runs each tick once across the worker instances the correctness never depends on it. The jobs are the following:

| Job | Every | Query | Action |
|---|---|---|---|
| Hold expiry | 30 s | status HELD, holdExpiresAt <= now | releaseCopy(EXPIRED), HoldExpired event |
| Late fees | 5 min | status ON_LOAN, dueDate < today | reconcileLateFees (8.1) |
| Purchase | 5 min | status ON_LOAN, purchaseDay <= today | reconcileLateFees, which closes the loan (8.2) |
| Due-soon reminders | 5 min | status ON_LOAN, dueDate <= today + 2, dueDate >= today, dueSoonQueued false | DueSoon event due-soon:{id}, set flag |
| Overdue reminders | 5 min | status ON_LOAN, dueDate <= today - 7, overdueQueued false | Overdue event overdue-7d:{id}, set flag |
| Waitlist sweep | 1 min | waitingCount > 0, committed < copies | serveWaitlist (5.2) |
| Outbox relay | 2 s | see 9 | Move outbox rows to the queue emails |
| Catalogue import | on upload | importUploads document with the runId of the job | importReferences on the file of the upload, source upload (4.11) |

The worker of the queue scheduled runs with a concurrency of 4, so a long late-fee run does not delay the outbox relay. With FEATURE_TIME_TRAVEL=true every interval of the table above is capped at 10 s, as described in the chapter 7.2.

### 8.1 Reconciling late fees

The function reconcileLateFees(loan, now) posts the late days that are missing on one loan, running in a transaction with the following steps:

1. The days are days = lateDays(dueDate, now), capped at the purchase day. If days is not greater than lateDaysPosted the function stops.
2. The loan is updated first, with the filter { _id, status: "ON_LOAN", lateDaysPosted: <read value> }, setting lateDaysPosted to days and adding the new fees to lateFeesCents. If modifiedCount is 0 another run already posted them and the function stops.
3. The balance of the member gets one $inc with the sum, with no lower bound, because late fees may go negative.
4. One insertMany writes a LATE_FEE transaction per missing day, from lateDaysPosted + 1 to days, with the key late-fee:{id}:{day} and the amount min(20, retailPriceCents - lateFeesCents) for each day in order.
5. If lateFeesCents reaches retailPriceCents the loan is purchased (8.2).

The order of the steps matters, because two concurrent runs both write the loan in step 2, so the second gets a WriteConflict, which is transient and retried by the transaction with fresh data. If the inserts came first the second run would get a duplicate key error instead, which aborts the transaction and is not retried, while the unique key stays as the last safety net. The callers are the late-fee job, the purchase job, the hold placement (5.1), the waitlist promotion (5.2) and the return, and like this the result never depends on when the job last ran, so a jump of 100 days posts the 100 days in one insertMany.

### 8.2 Purchase

When lateFeesCents reaches retailPriceCents, on purchaseDay, the same transaction does the following:

- the loan becomes PURCHASED, active false, closedAt set
- the reference gets $inc: { copies: -1, committed: -1 }
- the member gets commitments -1
- the LoanPurchased event is logged at info level with the borrowingId (no email, FD 9.1)

The waitlist is not served, because no copy came back, and a return on a PURCHASED loan answers 409 LOAN_PURCHASED. The screens read only the posted values, so My loans and the wallet always agree. The posted fees are at most one job interval late after midnight and the hold check reconciles by itself (5.1).

## 9. Email delivery

The business transactions write the domain event into emailOutbox with a unique eventKey in the same transaction as the change, which means that the email exists if and only if the event happened. A duplicate eventKey is ignored, which makes "once per event" a database guarantee. Only the events with an email are stored (HoldPlaced, HoldExpired, DueSoon, Overdue, WaitlistCancelled, PasswordResetRequested), while the others are only logged. Then the relay, which runs every 2 seconds, reads the PENDING rows, adds each one to the queue emails and sets the row QUEUED with enqueuedAt, with a conditional update that matches only a row still PENDING, using the following job options:

```js
emails.add("send", { outboxId }, {
  jobId: eventKey.replaceAll(":", "."),
  attempts: 8,
  backoff: { type: "exponential", delay: 660000 },
  removeOnComplete: { age: 86400 },
  removeOnFail: { age: 604800 }
})
```

The jobId comes from the eventKey with the colons replaced by dots, because BullMQ refuses custom ids that contain a colon. The relay also adds again the rows QUEUED for more than 10 minutes and not SENT in order to cover a loss of the Redis data, and while the job still exists in Redis the same jobId makes the add a no-op. Once the job starts the email worker loads the row, and if the row is SENT or DROPPED the job ends, while if the recipient is deleted the row becomes DROPPED. Otherwise the worker claims the row with a findOneAndUpdate on { _id, status in [PENDING, QUEUED], claimedUntil null or older than now }, which sets claimedUntil to now + 60 seconds, and if nothing matches while the row is still PENDING or QUEUED it throws OutboxRowBusyError, so BullMQ retries later and the retry finds the row SENT. The 60 seconds stay above each SMTP timeout of the transport, so a normal send ends before its lease, while a crashed worker is recovered when the lease expires. The socket timeout restarts at every SMTP step, so a server that answers very slowly can keep a send past the lease and a second worker can claim the row, which is the same residual duplicate of a crash after the send, and the stable Message-ID covers it. The release of the claim and the update to FAILED also filter on the claimedUntil that the worker set, so a worker whose lease expired never clears the claim of the next one or fails a row that the next one is sending. If the write of SENT fails on the last attempt after the SMTP server accepted the message, the row becomes FAILED even if the email went out, because a row left open would be sent again a week later, when BullMQ removes the failed job and the relay adds it again. Then the email is sent over SMTP with the header Message-ID set to the following value:

```
<{jobId}@library.local>
```

On success the row becomes SENT with a conditional update on status PENDING or QUEUED, which clears the claim, because the worker can start the job before the relay writes QUEUED and a row already SENT never goes back. On failure the claim is released and BullMQ retries the job with an exponential backoff from 11 minutes, so the 8 attempts cover about 23 hours, as the functional design asks. The handler receives a second argument { attemptsMade, attempts } from the queue port, and on the final failure (attemptsMade + 1 equal to attempts) the row becomes FAILED, with the same filter on PENDING or QUEUED, and an error is logged. An error of the rendering (an unknown template, data that fails the schema of the template, a reset link of another origin) gives the same result on every attempt, so the row becomes FAILED at the first one and the job ends without a retry. The final updates to SENT, DROPPED and FAILED also remove the link from the row (10). The workers use maxRetriesPerRequest: null on the ioredis connection and close on SIGTERM, so a job in progress ends before the container stops (section 1.1). The queues are created on a second connection with enableOfflineQueue: false, while the workers keep the connection with maxRetriesPerRequest: null that BullMQ requires, so while Redis is down an add fails at once instead of waiting, the relay stops its run at the first failed add and the row stays PENDING for the next run. Every worker and queue has a listener on the error event, which logs the error, because without it a lost connection to Redis is an unhandled error event. A failed job stays in Redis for 7 days for inspection and then it is removed, while the FAILED row in the outbox keeps the record. With this solution no event is lost and no event is sent twice in normal operation, and the only duplicate is a crash after the SMTP server accepted the message and before SENT is written, which the stable Message-ID lets a provider deduplicate. Exactly-once over SMTP is not possible, and the README says so.

The events with an email, their keys, the templates and the data of each row are the following:

| Event | eventKey | Template | Data |
|---|---|---|---|
| PasswordResetRequested | password-reset:{passwordResetId} | password-reset | resetUrl |
| HoldPlaced | hold-ready:{borrowingId} | hold-ready | title, author, holdExpiresAt (ISO string) |
| HoldExpired | hold-expired:{borrowingId} | hold-expired | title, author |
| DueSoon | due-soon:{borrowingId} | due-soon | title, author, dueDate |
| Overdue | overdue-7d:{borrowingId} | overdue | title, author, dueDate |
| WaitlistCancelled | waitlist-cancelled:{waitlistEntryId} | waitlist-cancelled | title, author |

## 10. Security

The security measures are the following:

| Area | Measure |
|---|---|
| Sessions | Cookie HttpOnly, SameSite=Lax, Path=/. Named __Host-sid with Secure outside local, so it cannot be set by a subdomain, and sid on plain HTTP locally. 7-day sliding expiry on real time with an absolute limit of 30 days from the login (4.2), lastSeenAt refreshed at most once a minute. Logout deletes the row. |
| CSRF | Same-origin SPA. State-changing requests must carry Content-Type: application/json and a matching Origin. The only exception is POST /imports, which carries Content-Type: text/csv and the same Origin check. |
| Import upload | Librarian only. The route accepts only Content-Type text/csv (415 otherwise) and at most 5 MB (413), and an empty body is refused (400). The file is stored as bytes and parsed only in the worker, with the parser of the seed, so a hostile file can at worst produce anomalies. No path, file name or other value of the request is used to open a file, because the content never touches the file system. The lock of 4.11 limits the work to one import at a time. The 5 MB limit of nginx applies to the route POST /api/v1/imports only (location = /api/v1/imports), while every other route keeps the default of 1 MB. The parser refuses a record over 65 536 bytes, the stored anomalies are capped at 10 000 per run and cut to 200 characters, and the logs hold only runId, kind and line of an anomaly (4.10). |
| Passwords | argon2id with m=19456 (19 MiB), t=2, p=1, 16-byte random salt and 32-byte hash, stored as a PHC string, compared with timingSafeEqual. These are the minimum parameters of OWASP. |
| Enumeration | Same login error for unknown email and wrong password, same reset answer for every email. For an unknown email the login still verifies the password against a fixed dummy hash, so the answer takes the same time. The sign-up still answers that an email is taken, because a generic answer needs the email verification that is out of scope, and the rate limits slow down a scan. This is an accepted risk. |
| Reset tokens | 32 random bytes, SHA-256 stored, 1 hour, single use, older tokens deleted on a new request, all sessions deleted on reset. The link is built from APP_BASE_URL and never from the Host header of the request, which a client controls, with the token in the fragment, so it never reaches the nginx access log or a Referer header. The link is the only copy of the token in clear and it lives in the outbox row (data.resetUrl) only until the delivery, because the worker erases it when the row becomes SENT, DROPPED or FAILED, and the link is dead anyway after 1 hour or after the first use. The production path is the link encrypted in the row, with a key in the env that the email worker uses. |
| Rate limiting | express-rate-limit on login, sign-up, reset and account deletion per client address (1.1), plus a limit per account on login and reset with the lowercase email as key and on account deletion with the session user id as key, so a slow attack from many addresses on one account is stopped too. Account deletion asks for the password again, so without these limits a stolen session could guess it without bound. The window is 15 minutes and the values are the following: per client address login 20, sign-up 10, reset request 10, reset confirm 20 and account deletion 10, per account login 5, reset request 3 and account deletion 5. The account deletion limiters run after the role check, so an anonymous call answers 401 and is not counted. The per account limiters of login and reset read the email from the body after the Zod parse, and a refused request answers 429 RATE_LIMITED with the header Retry-After. The limiters use the real clock (7.1). The store is the default memory store, so each api instance counts on its own and N instances allow N times the limit. This is an accepted limit of the solution, since the api does not connect to Redis (1.1), and the production path is a shared store such as rate-limit-redis. |
| Input | Zod on every body, params and query, unknown keys rejected, regex input escaped. |
| Payment callback | HMAC-SHA256 with a shared secret in X-Signature, computed on the raw bytes of the body, which the route reads with express.raw before parsing them, because a JSON parsed and serialized again does not give the same bytes. The signed value is X-Timestamp + "." + the raw body, where X-Timestamp is the Unix time in seconds and X-Signature is the lowercase hex of the HMAC, and a timestamp more than 5 minutes older or newer than the real clock is rejected. A missing or wrong signature or a timestamp out of the window answers 401 UNAUTHENTICATED. The signature is compared with timingSafeEqual after a check on the length, because timingSafeEqual throws on buffers of different length. The payments collection binds paymentId, member and amount, so a repeated id with another amount is rejected and a replay inside the window is harmless. |
| Mock provider | The mock provider route is always mounted and credits a member without a real payment, as section 1 describes. The local stack ships a known webhook secret as the default of PAYMENT_WEBHOOK_SECRET. A real deployment sets its own secret of at least 16 characters and drops the mock routes. This is an accepted risk. |
| Authorisation | requireRole middleware that accepts MEMBER or LIBRARIAN. Members only ever read their own data. |
| Headers | helmet on the api responses. The SPA responses get their headers from nginx (1.1): Content-Security-Policy with frame-ancestors 'none', X-Content-Type-Options nosniff and Referrer-Policy no-referrer. |
| Logs | pino redacts req.headers.cookie, req.headers["x-signature"], res.headers["set-cookie"], req.body.password and req.body.token, so no session, password or reset token reaches the logs. |
| Dependencies | Pinned patched versions (section 2), the body-parser override, npm audit --omit=dev --audit-level=high in CI. |
| Dev server | The Vite dev server is never exposed. Compose serves the built SPA through nginx. |
| Time travel | The dev clock routes are mounted only behind FEATURE_TIME_TRAVEL, default false (true only in the local docker-compose.yml for the demo), and only for librarians. |
| API docs page | Swagger UI at /api/docs/ is a third party script that runs on the same origin as the session cookie, so it is mounted only behind FEATURE_API_DOCS (default false in the config, true in the local stack), from swagger-ui-dist pinned to an exact version and served by the api itself, with no CDN. Only the /api/docs path gets its own Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'. Only the files the page needs are served from the package, so its package.json, source maps and OAuth redirect page answer 404. Swagger UI needs 'unsafe-inline' for its styles, while no inline script runs because the initializer is a separate file with validatorUrl null and queryConfigEnabled false, so the page calls no external service and ignores a document URL passed in the query. The /api/v1 routes keep the helmet header. swagger-ui-dist depends on @scarf/scarf, whose install script sends analytics, so the root package.json disables it with scarfSettings and the Dockerfile and CI also set SCARF_ANALYTICS=false. Try it out goes through the same session, Origin check and rate limits as the web, and it can not call the payment callback, which needs the HMAC signature. |

## 11. API

The base path is /api/v1 and the requests and responses are JSON, while the errors have the following shape:

```json
{ "error": { "code": "NO_COPY_AVAILABLE", "message": "...", "details": {} } }
```

The HTTP status is 400 (validation), 401, 403, 404, 409 (business rule), 413, 415, 422 or 429, with one exception, which is the status 503 that only GET /health may answer, and the endpoints are the following:

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | /health | public | Healthcheck used by Docker Compose. Answers 200 `{ "status": "ok" }` when MongoDB answers a ping, otherwise 503 `{ "status": "unavailable" }`, with a plain body and not the error envelope |
| POST | /auth/signup | public | Create member, start session |
| POST | /auth/login | public | Start session |
| POST | /auth/logout | any | End session |
| GET | /auth/me | any | Current user, balance, commitments |
| POST | /auth/password-reset/request | public | Send reset email |
| POST | /auth/password-reset/confirm | public | Set new password |
| DELETE | /account | member | Delete own account (password in body) |
| GET | /references | any | Search: title, author, yearFrom, yearTo, cursor |
| GET | /references/latest-publications | any | Latest 20 by year and title, no params, no cursor. Errors: 400, 401 |
| GET | /references/:id | any | Details, free copies, my status on it |
| POST | /references | librarian | Add |
| PATCH | /references/:id | librarian | Edit |
| DELETE | /references/:id | librarian | Delete |
| POST | /references/:id/holds | member | Place hold |
| POST | /references/:id/waitlist | member | Join waitlist |
| DELETE | /references/:id/waitlist | member | Leave waitlist |
| GET | /me/borrowings | member | Own holds, loans, waitlist, history |
| POST | /borrowings/:id/cancel | member | Cancel own hold |
| GET | /desk/borrowings | librarian | Active holds and loans by email or isbn |
| POST | /borrowings/:id/pickup | librarian | Confirm pickup |
| POST | /borrowings/:id/return | librarian | Record return |
| GET | /borrowings | librarian | Everyone's history, filters email, isbn, status, cursor |
| GET | /imports | librarian | Import runs, newest first, 20 per page, cursor. Errors: 400, 401, 403 |
| POST | /imports | librarian | Upload a CSV file (Content-Type text/csv, at most 5 MB), answers 202 { runId } and the worker imports it. Errors: 400, 401, 403, 413, 415, 409 IMPORT_IN_PROGRESS |
| GET | /imports/:runId | librarian | One import run with its counters. Errors: 401, 403, 404 |
| GET | /imports/:runId/anomalies | librarian | Anomalies of one run, kind required, 50 per page in the order of _id, cursor. Errors: 400, 401, 403, 404 (a runId that is not an id answers 404) |
| GET | /me/wallet | member | Balance and lines, late fees grouped per loan; lateFeesOf=:borrowingId for the daily rows |
| POST | /me/wallet/top-ups | member | Create a payment, returns paymentId |
| POST | /payments/callback | provider (HMAC) | Payment succeeded, idempotent on paymentId |
| POST | /mock-provider/pay/:paymentId | member | Simulates the provider: calls the callback twice |
| GET | /dev/clock | librarian, dev only | Current offset and business time |
| POST | /dev/clock | librarian, dev only | Advance the business clock by days or hours |
| GET | /openapi.json | public, FEATURE_API_DOCS only | OpenAPI 3.1 document of the api |

Section 5 names the errors of each step (LIMIT_REACHED, BALANCE_TOO_LOW, NO_COPY_AVAILABLE, ALREADY_HAS_REFERENCE, ALREADY_WAITING), while the rules of section 5 and 8 add the following:

- HOLD_EXPIRED: cancel or pickup of a hold past its expiry (5.2, 5.3)
- LOAN_PURCHASED: return of a loan already purchased by late fees (8.2)
- COPY_AVAILABLE: join of a waitlist while a copy is free (5.5)
- PAYMENT_MISMATCH: payment callback with a known paymentId and another amount (4.6)
- IMPORT_IN_PROGRESS (409): upload of a catalogue file while another import holds the lock, with details { runId } of the running import (4.11)

The catalogue and the login core add the following codes, each one with its status:

- REFINE_SEARCH (422): no usable word and no year range, or the query hit maxTimeMS (6.4)
- ISBN_TAKEN (409): add of a reference with an ISBN already present, with details { field: "isbn" }
- COPIES_BELOW_COMMITTED (409): copies lowered below the active holds and loans, with details { field: "copies", committed }
- REFERENCE_IN_USE (409): delete of a reference with committed greater than 0
- UNAUTHENTICATED (401): no valid session
- INVALID_CREDENTIALS (401): wrong email or password
- FORBIDDEN (403): wrong role, or Origin not matching on a state-changing request

The accounts add the following codes:

- EMAIL_TAKEN (409): sign-up with an email already used, with details { field: "email" }
- RESET_LINK_INVALID (409): reset confirm with a token unknown, expired or already used
- WRONG_PASSWORD (403): account deletion with a wrong password, which is not INVALID_CREDENTIALS because the web routes to login on every 401 (12)
- HAS_COMMITMENTS (409): account deletion with active holds or loans, with details { commitments }
- NEGATIVE_BALANCE (409): account deletion with a negative balance, with details { amountToTopUpCents }
- RATE_LIMITED (429): too many requests on an auth route or on account deletion, with the header Retry-After (10)

When both HAS_COMMITMENTS and NEGATIVE_BALANCE apply, the answer is HAS_COMMITMENTS, since the books are returned first and the late fees of the return change the debt.

The README carries the full reference with request and response examples.

### 11.1 Route set and OpenAPI document

The goal of the route set is to keep every route and its documentation in one place, so each endpoint of the table above is declared as an operation (method, path, access, schemas of body, query and params, success answer, error statuses and business codes) and the module mounts it through a route set instead of a plain Express router. Every module exports a manifest with its base path and its operations, the app mounts the route sets of the modules and the converter in api/src/shared/http/openapi builds the OpenAPI 3.1 document from the same manifests, which means that a route can not be mounted without being in the document.

The access of an operation is one of the following values:

- public: no session, ex: health, signup and login
- signed-in: member or librarian session, the role any of the table
- member: member session only
- librarian: librarian session only
- provider: no session, only for the payment callback

The provider access is used only by POST /payments/callback, which is protected by the HMAC check of the chapter 10 and not by a session, while POST /mock-provider/pay/:paymentId stays member, since it is the member that simulates the payment from the web.

For every request the route set runs the access check, then the middlewares the operation needs before the parse (the raw body of the payment callback), then the parse of body, query and params in this order, then the middlewares after the parse and at the end the handler, which receives only the parsed values and the current user. A body or a query that does not match its strict schema answers VALIDATION_ERROR 400 with the Zod issues in details, while params that do not match answer NOT_FOUND 404 with the message of the operation (ex: Reference not found), because an id that can not exist is a resource that does not exist. Every non-GET operation declares a JSON body, an empty strict object when it takes no input, with the only exception of the payment callback, which documents its body and the X-Timestamp and X-Signature headers without parsing them, since the HMAC check is needed to run on the raw body first.

The move to the route set keeps the answers of the declared routes, with the following accepted differences:

- year after the current one: the check moved from the schema into the catalogue service (add and edit), so the document does not change every year, and a body with a wrong field and a future year answers first with the schema issues and only on the next request with the year issue, a PATCH with a malformed id and a future year answers NOT_FOUND 404 instead of VALIDATION_ERROR 400 since the params are parsed before the service runs, and a non-integer future year (ex: 3000.5) reports only the int issue in details, with the same code and status
- unknown subpaths and unknown methods on known paths under /account, /references and /dev (the last one only with FEATURE_TIME_TRAVEL): they answer 404 NOT_FOUND instead of 401 or 403 (ex: GET /account, PUT /references/:id), because the role is checked per operation and no more on the whole router
- OPTIONS under /account, /references and /dev: for the same reason it answers 200 with the Allow header (ex: Allow: DELETE on /account) instead of 401 or 403, and it exposes nothing that the document does not list already
- waitlist parse order on POST and DELETE /references/:id/waitlist: the body is parsed before the query like on every other route, so a request with a bad query and a bad body still answers VALIDATION_ERROR 400 but details carry the body issues instead of the query issues
- non-empty body on DELETE /references/:id and POST /auth/logout: it answers VALIDATION_ERROR 400 where before the body was ignored, and the web sends no body there

Every view that the api answers is a z.strictObject with a component id, in the module that owns it, and its TypeScript type is z.infer of the schema. So the document says additionalProperties false on every view, and the mappers are checked by the type checker against the schema. Dates leave the api as ISO strings, with format date-time, or format date for dueDate and for the day of a late fee. Amounts are integer Cents, like everywhere else.

createApp takes the option validateResponses, false by default and never read from the environment. It is on only in the tests, through api/test/support/create-test-app.ts. When it is on, every answer is checked before it leaves, with the following rules:

- success status: the body is checked against the response schema of the operation
- error statuses declared by the operation, and 413, 415, 429 and 500 on any operation: the body is checked against the error envelope
- 204: no body, nothing to check
- 503: only the health operation may answer it, with the plain { status } body
- any other status the operation does not declare: the answer becomes INTERNAL_ERROR 500, with a message that names the method, the path, the status and the paths of the wrong fields
- an answer with no operation (an unknown path, an error of the body parser): the body is checked against the error envelope only

The body sent is always the original one, never the parsed one.

The document is served on GET /api/v1/openapi.json without session only when FEATURE_API_DOCS is true (default false), otherwise the path answers 404 NOT_FOUND, and this route is not part of the document itself. The same flag mounts the Swagger UI page on GET /api/docs/ over that document (chapter 10), with the static files of swagger-ui-dist mounted through the route set, and the page is not part of the document either. The served document follows FEATURE_TIME_TRAVEL, while the copy committed in docs/openapi.json is built with FEATURE_TIME_TRAVEL off, so the /dev paths are not in it. The committed copy has 2-space indent and a final newline and it does not depend on APP_BASE_URL (the session cookie is described as sid, named __Host-sid over https), so two runs on any machine give the same text. After a route changes, the document should be regenerated with the following command:

$ npm run openapi

## 12. Front-end

The server state lives in TanStack Query only, where a mutation invalidates exactly the keys it affects, so a hold invalidates the reference detail, the searches, borrowings and me, and joining or leaving a waitlist invalidates the reference detail, the searches and borrowings. For the search as you type the filters live in the URL and a 250 ms debounce feeds useInfiniteQuery, with the option placeholderData: keepPreviousData that avoids flicker. TanStack passes an AbortSignal to fetch, so an older request is cancelled and can never overwrite a newer result.

The session is loaded at start by the key me and the routes are guarded by role, while a 401 anywhere clears the cache and routes to login. For the business errors the API code maps to a message next to the action, and a 409 refetches the affected queries, so the page shows the real state after a race.

The late fees are shown as they build up, since My loans shows the fees already posted (same numbers as the wallet) and refetches every minute while open. The Join waitlist button says that a hold will be placed automatically, with the €3 charge, when a copy comes back, while in the wallet the late fees are grouped per loan with the number of days, so 100 rows of €0.20 stay readable. At the desk a return on a purchased loan shows the purchased message instead of a generic error.

The styling uses Tailwind utility classes, with no component library. The query keys are the following, where the shared prefix ["references"] is what a mutation or a 409 invalidates, so the searches and the details refetch together:

```
["me"]
["references", "search", filters]
["references", "search", "latest"]
["references", "detail", id]
["borrowings"]
["wallet"]
["desk", query]
["history", filters]
```

The key of the latest publications sits under the prefix ["references", "search"], so the mutations and the desk refresh it together with the searches.

The librarian history uses the key history, which pickup and return invalidate.

## 13. Seed

The start-up is split in two idempotent services. The prepare-db service is a one-shot that exits, so every docker compose up runs it again. The seed service stays running and idle after a successful import, and compose leaves an unchanged running container alone, so the seed runs again only after a failed run, a docker compose down, a recreate or rebuild of the container, or docker compose restart seed. The prepare-db service runs before the api and the worker: it creates all the indexes explicitly because Mongoose runs with autoIndex false, and it upserts the librarian by email with $setOnInsert, with the credentials taken from the env variables LIBRARIAN_EMAIL and LIBRARIAN_PASSWORD. It stays blocking and it is fast, because the search queries hint the prefix indexes, which must exist, and the login needs the librarian. The seed service starts after prepare-db and runs in parallel with the api and the worker, so the platform does not wait for the import. The seed streams the CSV with csv-parse, decodes the HTML entities with decodeHTML of the library entities and removes the HTML tags (row 1688 has an encoded italic tag in the title). For each row the seed uppercases a final x of the ISBN, maps year 0 or an empty year to null, computes the normalised fields and writes in batches of 1,000 with bulkWrite updateOne({ isbn }, { $setOnInsert: doc }, { upsert: true }), unordered and four batches at a time, as described in the chapter 6.5.

An anomaly never blocks the import. The reader gives the lines where each record starts, counted from the raw text of the record that csv-parse returns, and with skip_records_with_error a malformed record becomes an entry of the stream instead of an error, so the seed goes on with the next record. A malformed quote can swallow the following records until the end of the file, and in this case the gap between recordsRead and the number of rows of the file shows it. Every anomaly (the kinds are in the section 4.10) is written with one log line of level warn, with the fields runId, kind, rowId, line, isbn and detail, and it is added to a buffer that is inserted with insertMany unordered after each batch and at the end. An id that is not an ISBN, ex: B00009ANY9, which is an ASIN, is recorded as INVALID_ISBN, and an isbn enters the set of the accepted ones only after the row passes the validation, so a row with an empty title does not turn the next valid row with the same isbn into a duplicate.

The order of the steps is the same on every path: the seed inserts the run as RUNNING, reads and writes, waits for every batch in flight with Promise.allSettled, flushes the buffer of the anomalies and updates the run (COMPLETED, or ABORTED with the anomaly IMPORT_ABORTED when the reader or a batch without per-row errors, ex: a network timeout, fails). After the update the error is rethrown, so the process exits with code 1 as before, and the caller closes the connection. A failing anomaly write is logged with the level error and it never stops the import, which means that the anomaliesByKind counters of the run can be higher than the documents found in importAnomalies. When the database is not reachable at all, the log line of the error is the only record of the run.

## 14. Testing

Every rule is tested in one place only, and the levels are the following:

| Level | What | Tools |
|---|---|---|
| Unit | Brussels days, prefix keys, normalisation, stop-words, CSV mapping, eligibility | Jest |
| Property-based | Money only: accruedLateFee never exceeds the retail price, is monotonic and counts whole days across DST, the balance equals the sum of the transactions after random sequences of operations | fast-check |
| BDD | 15-25 scenarios from the functional design rules | Cucumber, tsx, mongodb-memory-server |
| Concurrency | 20 concurrent holds on 1 copy give exactly 1 hold, limit of 3 under concurrency, join vs release, reconcile from the job vs hold, two email workers on the same row with a slow mailer give one send and one OutboxRowBusyError, two reminder runs at the same time give one row per loan | Jest, mongodb-memory-server |
| HTTP | Auth flows, logout invalidation, role checks, validation errors | Supertest |
| Queue | In-memory adapter of the queue port in every test, with the JobContext { attemptsMade, attempts }, two integration tests with a real Redis: the adapter with the queue offline, and the email path from the relay to SENT with two worker instances | Jest |
| Email | Worker with a RecordingMailer: send with the Message-ID, final states, claim and release, FAILED on the last attempt with one error log, drop of a deleted recipient, relay order and re-add after 10 minutes, templates with Brussels time | Jest, mongodb-memory-server |
| Front-end | Search debounce and stale responses, hold button states, error mapping | Vitest, React Testing Library |

The BDD scenarios cover holds and limits, expiry vs pickup and vs cancel, waitlist skip, promotion and sweep, late fees, purchase, idempotent top-up and account deletion, and they run against the application layer, not HTTP. A MongoMemoryReplSet starts in BeforeAll, the database is cleaned in Before and the World holds a fake BusinessClock, and the scenarios replace the rule-level integration tests. Example:

```gherkin
Scenario: An expired hold cannot be cancelled
  Given today is 2027-03-10 in Brussels
  And the member "anna" has a balance of 10.00 euro
  And "anna" placed a hold on "9780747532743"
  When 49 hours pass
  And "anna" cancels the hold
  Then the answer is HOLD_EXPIRED
  And the balance of "anna" is 7.00 euro
```

After every BDD and concurrency scenario a ledger check compares the balanceCents of each member with the sum of its transactions and with the balanceAfterCents of the last one. This means that a drift between the cache and the ledger fails the test that caused it.

The route set of the chapter 11.1 has its own tests in api/test/shared/http/openapi. The coverage test builds the app with FEATURE_TIME_TRAVEL on and off and checks that the operations mounted are exactly the operations of the document, each method and path once, and that GET /api/v1/openapi.json is mounted but stays out of the document. The document rules test validates the document against the OpenAPI 3.1 schema and checks the rules of the chapter 11.1, which are a JSON body on every non-GET but the payment callback, no required body where the operation takes no input, the body and the signature headers of the callback, no transform in the response schemas, a schema without additional properties on every 200 and 201 answer and a tag per module. The HTTP tests build the app through createTestApp, so every answer they get also passes the contract check of the chapter 11.1. Since a route mounted outside the route set would escape both tests, an ESLint rule fails on the calls get, post, patch, put, delete, all and route of a router or of the app, on use with an inline function, on express.Router() and on the import of Router from express, in every file under api/src except the route set and app.ts, and the test:guards script checks that the rule hits and misses where expected.

CI runs lint, type check, tests, build and npm audit for api and web on every pull request. After the type check it regenerates the OpenAPI document and runs git diff --exit-code docs/openapi.json, so a route changed without committing the new document fails the pull request.

## 15. Delivery plan

The work is split in vertical slices, each one usable end to end with its screens, and every slice is an epic that is merged into main with its own pull requests. The slices are the following:

| Epic | Slice |
|---|---|
| E1 | Scaffolding and CI: workspaces, Docker Compose (replica set, Redis, Mailpit), API and web skeletons |
| E2 | Catalogue, seed and search with its screen, plus the login core: login, logout, me, roles and the screen S1 |
| E3 | Sign-up, password reset, account deletion and rate limits, with the screens S2, S3, S4 and S9 |
| E4 | Holds, loans and desk, with their screens |
| E5 | Wallet, top-up and late fees, with their screens |
| E6 | Waitlist |
| E7 | Notifications |
| E8 | Time travel, README and AI usage |

The BusinessClock and the queue port are part of E1, because every later slice depends on them, while E8 adds only the dev clock routes on top. If the time runs out the following items are dropped first, each one documented in the README as left out:

- the mongodb-atlas-local search profile
- E2E browser tests
- the waitlist-cancelled email
- rate limiting
- librarian history filters beyond the member email
