# Technical Design - Book Library Platform

17th December 2026

Version 1.0

Authors:

Enrico Schintu

This document implements the [functional design](functional-design.md). Section numbers like F7.2 point to it.

Contents:

1. Architecture
2. Stack
3. Repository layout
4. Data model
5. Consistency and concurrency
6. Catalogue search at 100M references
7. Time
8. Jobs (worker)
9. Email delivery
10. Security
11. API
12. Front-end
13. Seed
14. Testing
15. Delivery plan

---

## 1. Architecture

The solution is a single page application that talks to a stateless HTTP API, backed by one MongoDB database. A separate worker process runs the time-driven jobs and delivers the emails. The logical view of the components is the following:

![Solution architecture](diagrams/solution-architecture.png)

The services of the solution are described in the following table:

| Service | Image | Role |
|---|---|---|
| mongo | mongo:7 | Single-node replica set rs0. A replica set is required for multi-document transactions. |
| seed | api image, node dist/seed.js | Creates indexes, loads the CSV and the librarian, then exits. The api and the worker start after it completes. |
| api | api/Dockerfile | Stateless HTTP API. Several instances can run side by side. |
| worker | api image, node dist/worker.js | Time-driven jobs and email delivery. It is safe to run it in several instances. |
| web | web/Dockerfile | nginx serving the built SPA and proxying /api to the api, so the browser sees one origin. |
| mailpit | axllent/mailpit | SMTP on 1025, web UI on 8025. |

We do not use Redis and we do not use a message broker. MongoDB already gives atomic conditional updates, unique indexes, TTL indexes and transactions, which is all the coordination this system needs (sessions, idempotency, job claims, outbox). This means that there is one less moving part to run and to explain. Section 11 lists when that stops being true.

### 1.1 Infrastructure

The whole solution is started by Docker Compose, in order to run it with a single docker compose up command. All the services join one compose network and reach each other by service name. Example: the api contacts the database at the host mongo on port 27017, and the worker contacts Mailpit at the host mailpit on port 1025.

![Infrastructure](diagrams/infrastructure.png)

Only two ports are published to the host. The web service is available at http://localhost:8080 (nginx listens on port 80 inside the container) and the Mailpit UI at http://localhost:8025. The api on port 3000, mongo on port 27017 and the Mailpit SMTP on port 1025 stay internal to the network. This means that the browser can reach the platform only passing through nginx, which serves the SPA and proxies the /api requests to the api.

The database files live in the named volume mongo-data, so the data survives the restart of the containers. The services start in the following order:

1. mongo starts and becomes healthy once the replica set rs0 is initiated
2. seed starts and has to complete successfully
3. api and worker start
4. web starts

The api exposes a healthcheck on GET /api/v1/health. Compose uses it to know when the api is ready, before starting web.

The configuration is passed through a .env file, read by Compose. The variables are the following:

- MONGO_URL: connection string of the mongo service, with the replica set rs0
- LIBRARIAN_EMAIL: email of the librarian created by the seed
- LIBRARIAN_PASSWORD: password of the librarian created by the seed
- PAYMENT_WEBHOOK_SECRET: shared secret that signs the payment callback (section 10)
- SMTP_HOST: host of the SMTP server, mailpit locally
- SMTP_PORT: port of the SMTP server, 1025 locally

Example:

```
MONGO_URL=mongodb://mongo:27017/library?replicaSet=rs0
LIBRARIAN_EMAIL=librarian@library.local
LIBRARIAN_PASSWORD=change-me
PAYMENT_WEBHOOK_SECRET=change-me
SMTP_HOST=mailpit
SMTP_PORT=1025
```

The payment provider has no container. It is simulated by the api itself through the /mock-provider routes, which call the payment callback of the api (section 11). Locally the browser talks plain HTTP to localhost. In production TLS terminates in front of web, and the session cookie gets the Secure flag (section 10).

## 2. Stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node.js 22 LTS, TypeScript strict | Brief. |
| HTTP | Express 5 | Brief, native async error handling. |
| Database | MongoDB 7 with the official mongodb driver | Brief. The driver, not Mongoose, so transactions, sessions and index options stay explicit. |
| Validation | Zod | One schema per request body and query, inferred types. |
| Time zones | Luxon | Brussels calendar days across DST. |
| Passwords | Node crypto.scrypt | Memory-hard, no native build in Docker. |
| Email | Nodemailer over SMTP | Mailpit locally, any SMTP in production. |
| Logging | pino | Structured JSON logs. |
| Front-end | React 18, Vite, TypeScript, React Router, TanStack Query | Query handles caching, cancellation of stale requests and refetch after mutations, which is the state handling the brief looks at. |
| Styling | Pico.css (classless) | Readable screens with no design work. |
| Tests | Vitest, Supertest, mongodb-memory-server (replica set), React Testing Library | Real Mongo transactions in tests. |
| CI | GitHub Actions | Lint, type check, tests and build on every pull request. |

## 3. Repository layout

The repository is organised as the following tree:

```
api/
  src/
    app.ts, server.ts, worker.ts, seed.ts      entry points
    config/          env parsing (Zod)
    shared/          db, clock, errors, http helpers, money, brussels-time
    modules/
      auth/          sign-up, login, sessions, password reset
      accounts/      account deletion
      catalogue/     references, search, normalisation
      circulation/   holds, loans, waitlist, pickup, return
      wallet/        transactions, top-up, payments, late fees
      notifications/ outbox, templates, sender
    jobs/            hold expiry, late fees, reminders, outbox dispatcher
  test/
web/
  src/
    api/             typed client, query keys
    features/        auth, catalogue, loans, wallet, account, librarian
    components/
docker-compose.yml
.github/workflows/ci.yml
```

Each module has the file routes.ts (HTTP), service.ts (rules, transactions), repository.ts (queries) and schemas.ts (Zod). The files stay under 180 lines, so a module grows by adding files, not lines.

![API structure](diagrams/backend-modules.png)

## 4. Data model

Money is stored as integer euro cents everywhere. Instants are stored as UTC Date. Brussels calendar days are stored as YYYY-MM-DD strings.

![Data model](diagrams/data-model.png)

### 4.1 users

```ts
{
  _id: ObjectId,
  role: "MEMBER" | "LIBRARIAN",
  email: string | null,          // lowercase; null once deleted
  passwordHash: string | null,   // scrypt$N$r$p$salt$hash
  balanceCents: number,          // members only, cached sum of wallet transactions
  commitments: number,           // members only, active holds + active loans
  deletedAt: Date | null,
  createdAt: Date
}
```

Indexes: { email: 1 } unique, partial on email of type string.

The fields balanceCents and commitments live on the user, in order to enforce the limit of 3 and the €3 balance rule atomically with one conditional findOneAndUpdate (5.1).

### 4.2 sessions and passwordResets

```ts
sessions:       { _id, tokenHash, userId, expiresAt, lastSeenAt, createdAt }
passwordResets: { _id, tokenHash, userId, expiresAt, usedAt: Date | null }
```

- The browser holds a random 32-byte token and the database holds only its SHA-256, so a database leak does not leak sessions
- Indexes: { tokenHash: 1 } unique, { expiresAt: 1 } TTL (expireAfterSeconds: 0), { userId: 1 }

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
  titleNorm: string, authorNorm: string,
  titlePrefixes: string[],       // search keys, see 6
  authorPrefixes: string[],
  sortKey: string,               // titleNorm + "\u0000" + isbn
  createdAt: Date, updatedAt: Date
}
```

Free copies are copies minus committed. Holding a copy is one conditional $inc on committed.

### 4.4 borrowings

A hold and the loan it becomes are one document, because the loan is the continuation of the hold and both count as one commitment.

```ts
{
  _id: ObjectId,
  memberId: ObjectId, referenceId: ObjectId,
  status: "HELD" | "ON_LOAN" | "RETURNED" | "PURCHASED" | "CANCELLED" | "EXPIRED",
  active: boolean,               // true for HELD and ON_LOAN
  source: "ONLINE" | "WAITLIST",
  heldAt: Date, holdExpiresAt: Date,
  pickedUpAt: Date | null, dueDate: string | null,   // Brussels YYYY-MM-DD
  closedAt: Date | null,
  retailPriceCents: number | null,                   // frozen at pickup
  lateDaysCharged: number, lateFeesCents: number,
  dueSoonQueued: boolean, overdueQueued: boolean
}
```

The indexes of the collection are the following:

| Index | Purpose |
|---|---|
| { memberId: 1, referenceId: 1 } unique, partial { active: true } | Never two copies of the same reference, enforced by the database |
| { status: 1, holdExpiresAt: 1 } | Hold expiry job |
| { status: 1, dueDate: 1 } | Late fees and reminders |
| { memberId: 1, heldAt: -1 } | Member history |
| { referenceId: 1, status: 1 } | Desk and librarian history |

### 4.5 waitlist

```ts
{ _id, referenceId, memberId, status: "WAITING" | "PROMOTED" | "LEFT" | "CANCELLED", joinedAt, closedAt }
```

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
payments: { _id, paymentId, memberId, amountCents, status: "PENDING" | "SUCCEEDED", createdAt, succeededAt }
```

The idempotency keys are the following:

```
topup:{paymentId}
hold-fee:{borrowingId}
hold-refund:{borrowingId}
late-fee:{borrowingId}:{YYYY-MM-DD}
closure:{userId}
```

The unique index on idempotencyKey makes every charge happen at most once, whoever retries it.

Indexes: { idempotencyKey: 1 } unique, { memberId: 1, createdAt: -1 } and payments.{ paymentId: 1 } unique.

### 4.7 emailOutbox

```ts
{
  _id, eventKey: string,         // unique, e.g. "hold-ready:{borrowingId}"
  userId, to, template, data,
  status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "DROPPED",
  attempts: number, nextAttemptAt: Date, lockedUntil: Date | null, lastError: string | null,
  createdAt, sentAt
}
```

Indexes: { eventKey: 1 } unique, { status: 1, nextAttemptAt: 1 }.

## 5. Consistency and concurrency

### 5.1 Placing a hold (F7.2)

The hold is placed in one transaction (session.withTransaction), retried by the driver on transient errors and write conflicts. The steps are the following:

1. The user is updated with a conditional findOneAndUpdate. If nothing matches, we read the user once in order to return the precise error (limit, negative balance, low balance).

```js
users.findOneAndUpdate(
  { _id, role: "MEMBER", commitments: { $lt: 3 }, balanceCents: { $gte: 300 } },
  { $inc: { commitments: 1, balanceCents: -300 } })
```

2. The reference is updated with a conditional findOneAndUpdate. If nothing matches the error is NO_COPY_AVAILABLE.

```js
references.findOneAndUpdate(
  { _id, $expr: { $lt: ["$committed", "$copies"] } },
  { $inc: { committed: 1 } })
```

3. The borrowing is inserted with status HELD and holdExpiresAt set to now + 48h. A duplicate key on the partial unique index gives the error ALREADY_HAS_REFERENCE.
4. The HOLD_FEE transaction is inserted, with balanceAfterCents taken from step 1.
5. The WAITING entry of the member on that reference is closed, if there is one.
6. The outbox email hold-ready:{borrowingId} is inserted.

Any failure aborts the whole transaction, so there is no half-charged member and no leaked copy. Two members racing for the last copy both reach step 2. MongoDB serialises the writes on the reference document, so one transaction commits and the other retries, finds no copy and fails cleanly.

![Place a hold](diagrams/hold-flow.png)

### 5.2 Releasing a copy and serving the waitlist (F7.3, F7.4, F7.5, F7.7)

Cancel, expiry and return share the function releaseCopy(borrowing, newStatus), executed inside a transaction. The steps are the following:

1. The status is changed with a conditional update, like in the next example:

```js
borrowings.updateOne(
  { _id, status: <expected> },
  { $set: { status: newStatus, active: false, closedAt } })
```

If modifiedCount is 0, another request or another instance already did it. In this case the function stops and nothing else happens. This guard is what makes the jobs safe on several instances.

2. The reference gets $inc: { committed: -1 } and the member gets $inc: { commitments: -1 }, plus the refund or the fees of that transition.
3. The function serveWaitlist(referenceId) reads the WAITING entries in joinedAt, _id order, in batches of 20. For each entry it tries the steps 1-6 of 5.1 for that member with source WAITLIST. The first success ends the loop, while the failures (member not eligible) leave the entry in place. If the batch is exhausted the copy stays free.

Raising copies on a reference also calls serveWaitlist once per new free copy.

### 5.3 Pickup and expiry race (F7.4, F7.6)

The pickup updates the borrowing with the following filter:

```js
{ _id, status: "HELD", holdExpiresAt: { $gt: now } }
```

A hold past its expiry can never be collected, whether or not the expiry job has run. The expiry job uses the following filter:

```js
{ status: "HELD", holdExpiresAt: { $lte: now } }
```

The two filters are disjoint, so the two never both succeed.

### 5.4 Librarian edits (F6.2)

- Lower copies: updateOne({ _id, committed: { $lte: newCopies } }, { $set: { copies: newCopies } })
- Delete: in a transaction, deleteOne({ _id, committed: 0 }), then the waitlist entries of the reference are cancelled and their emails queued

## 6. Catalogue search at 100M references

### 6.1 The problem

At 100M documents any query that scans documents is too slow. Examples are an unanchored $regex, skip pagination or an index range followed by an in-memory sort of millions of matches. Mongo $text does not match prefixes, so it cannot serve search-as-you-type.

### 6.2 Prefix keys

At write time each title and author is normalised (NFKD, accents removed, lowercase, punctuation to spaces) and split into words. For every word, every prefix from 2 to 10 characters is stored in titlePrefixes or authorPrefixes.

Example:

```
"Harry Potter" -> ["ha","har","harr","harry","po","pot","pott","potte","potter"]
```

A typed prefix becomes an equality match on a multikey index, and equality keeps the index order of the next field. The indexes are the following:

| Index | Serves |
|---|---|
| { titlePrefixes: 1, sortKey: 1 } | title, with or without author and year |
| { authorPrefixes: 1, sortKey: 1 } | author only, with or without year |
| { year: 1, sortKey: 1 } | year range only |

The query for title = "harr pot" and author = "rowl" is the following:

```js
{
  titlePrefixes: { $all: ["harr", "pot"] },   // longest word first: drives the index bounds
  authorPrefixes: "rowl",
  sortKey: { $gt: cursor }                     // keyset pagination
}
sort { sortKey: 1 }, limit 21                  // 21st row tells if there is a next page
```

MongoDB walks titlePrefixes = "harr" in sortKey order, checks the other conditions on each document and stops after 21 matches. The cost is the matches it reads, not the size of the collection. Words longer than 10 characters use their 10-character prefix in the index plus an anchored check on titleNorm for the full word.

Year-only searches use { year: 1, sortKey: 1 } and are ordered by year, then title (F6.3). Their cursor is year + sortKey.

### 6.3 Limits and the production path

- Index size: about 60 keys per reference. At 100M references that is billions of index entries, sized in the hundreds of GB, sharded on a hashed _id
- The worst case is several common words that rarely appear together. The scan reads a lot of documents before finding 21 matches. A per-query maxTimeMS (2 s) bounds it and the API answers with a "refine your search" error
- With more time the search moves to Atlas Search or OpenSearch with an edge n-gram analyser, fed from MongoDB change streams. Same API contract, ranked results
- The script api/scripts/generate-catalogue.ts loads N synthetic references and prints explain("executionStats") for typical queries, to show that totalDocsExamined stays close to the page size

## 7. Time

### 7.1 Clock

All the rules read time through Clock.now(). Production uses the system clock and the tests use a fake clock moved by hand. No rule calls new Date() directly.

### 7.2 Brussels days

The file shared/brussels-time.ts exposes the following functions:

```
brusselsDay(instant): string      // the YYYY-MM-DD of the instant in Europe/Brussels
addDays(day, n): string           // calendar arithmetic, DST-proof
lateDays(dueDate, instant) = max(0, daysBetween(dueDate, brusselsDay(instant)))
```

Example: a book due on 2026-03-10 is 1 day late from 2026-03-11T00:00 Brussels time onward.

The due date at pickup is addDays(brusselsDay(pickedUpAt), 21).

## 8. Jobs (worker)

Each job runs in a loop with a fixed interval and processes the items through conditional updates, so two workers never double-process an item. There is no leader election. The jobs are the following:

| Job | Interval | Query | Action |
|---|---|---|---|
| Hold expiry | 30 s | status HELD, holdExpiresAt <= now | releaseCopy(EXPIRED), hold-expired email |
| Late fees | 5 min | status ON_LOAN, dueDate < today | Charge each missing late day (8.1) |
| Due-soon reminders | 5 min | status ON_LOAN, dueDate <= today + 2, dueDate >= today, dueSoonQueued false | Queue due-soon:{id}, set flag |
| Overdue reminders | 5 min | status ON_LOAN, dueDate <= today - 7, overdueQueued false | Queue overdue-7d:{id}, set flag |
| Outbox dispatcher | 2 s | see 9 | Send emails |

### 8.1 Charging late fees

For one loan, in a transaction, the steps are the following:

1. The days are days = lateDays(dueDate, now). For each day from lateDaysCharged + 1 to days, the fee is min(20, retailPriceCents - lateFeesCents) cents.
2. A LATE_FEE transaction is inserted per day with key late-fee:{id}:{day}, and the balance is updated with $inc, with no lower bound, because late fees may go negative.
3. The loan is updated with the filter { _id, lateDaysCharged: <read value> }, so a concurrent run fails and retries.
4. When lateFeesCents reaches retailPriceCents, the status becomes PURCHASED and active false. The reference gets $inc: { copies: -1, committed: -1 } and the member gets commitments -1. The waitlist is not served.

The same function runs at return before releaseCopy(RETURNED), so the result never depends on when the job last ran. Loans more than 100 days late are capped in one pass.

## 9. Email delivery

1. The business transactions insert the outbox rows in the same transaction as the change. The email exists if and only if the event happened. A duplicate eventKey is ignored, which makes "once per event" a database guarantee.
2. The dispatcher claims one row at a time. The claim is the following:

```js
findOneAndUpdate(
  { status: "PENDING", nextAttemptAt: { $lte: now } }       // or
  { status: "SENDING", lockedUntil: { $lt: now } },
  { status: "SENDING", lockedUntil: now + 60s, $inc: { attempts: 1 } })
```

3. If the recipient is deleted the row becomes DROPPED. Otherwise the email is sent over SMTP with the header Message-ID set to the following value:

```
<{eventKey}@library.local>
```

4. On success the row becomes SENT. On failure the row goes back to PENDING with nextAttemptAt = now + 30s * 2^(attempts-1). After 8 attempts the row becomes FAILED and an error is logged.
5. A worker that crashes mid-send leaves a SENDING row whose lock expires, then another worker picks it up.

Guarantee: no event is lost and no event is sent twice in normal operation. The only duplicate is a crash after the SMTP server accepted the message and before SENT is written. The stable Message-ID lets a provider deduplicate it. Exactly-once over SMTP is not possible, and the README says so.

## 10. Security

| Area | Measure |
|---|---|
| Sessions | Cookie sid, HttpOnly, SameSite=Lax, Secure outside local. 7-day sliding expiry, lastSeenAt refreshed at most once a minute. Logout deletes the row. |
| CSRF | Same-origin SPA. State-changing requests must carry Content-Type: application/json and a matching Origin. |
| Passwords | scrypt (N=2^15, r=8, p=1), random salt, timingSafeEqual. |
| Enumeration | Same login error for unknown email and wrong password, same reset answer for every email. |
| Reset tokens | 32 random bytes, SHA-256 stored, 1 hour, single use, older tokens deleted on a new request, all sessions deleted on reset. |
| Rate limiting | express-rate-limit on login, sign-up and reset (per IP, in memory, per instance). |
| Input | Zod on every body, params and query, unknown keys rejected, regex input escaped. |
| Payment callback | HMAC-SHA256 of the body with a shared secret in X-Signature, compared in constant time. |
| Authorisation | requireRole middleware that accepts MEMBER or LIBRARIAN. Members only ever read their own data. |
| Headers | helmet. |

## 11. API

The base path is /api/v1. Requests and responses are JSON. The errors have the following shape:

```json
{ "error": { "code": "NO_COPY_AVAILABLE", "message": "...", "details": {} } }
```

The HTTP status is 400 (validation), 401, 403, 404, 409 (business rule), 422 or 429. The endpoints are the following:

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | /health | public | Healthcheck used by Docker Compose |
| POST | /auth/signup | public | Create member, start session |
| POST | /auth/login | public | Start session |
| POST | /auth/logout | any | End session |
| GET | /auth/me | any | Current user, balance, commitments |
| POST | /auth/password-reset/request | public | Send reset email |
| POST | /auth/password-reset/confirm | public | Set new password |
| DELETE | /account | member | Delete own account (password in body) |
| GET | /references | any | Search: title, author, yearFrom, yearTo, cursor |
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
| GET | /me/wallet | member | Balance and transactions (cursor) |
| POST | /me/wallet/top-ups | member | Create a payment, returns paymentId |
| POST | /payments/callback | provider (HMAC) | Payment succeeded, idempotent on paymentId |
| POST | /mock-provider/pay/:paymentId | member | Simulates the provider: calls the callback twice |

The README carries the full reference with request and response examples.

## 12. Front-end

- Server state: it lives in TanStack Query only. A mutation invalidates exactly the keys it affects, so a hold invalidates reference, borrowings and me
- Search as you type: the filters live in the URL and a 250 ms debounce feeds useInfiniteQuery. TanStack passes an AbortSignal to fetch, so an older request is cancelled and can never overwrite a newer result. The option placeholderData: keepPreviousData avoids flicker
- Session: the key me loads at start. A 401 anywhere clears the cache and routes to login. The routes are guarded by role
- Business errors: the API code maps to a message next to the action. A 409 refetches the affected queries, so the page shows the real state after a race
- Late fees as they build up: My loans shows the fees already charged (same numbers as the wallet) and refetches every minute while open

The query keys are the following:

```
["me"]
["references", filters]
["reference", id]
["borrowings"]
["wallet"]
["desk", query]
```

## 13. Seed

- It runs as the seed service before the api and the worker. It is idempotent, so every docker compose up runs it
- It creates all the indexes, then streams the CSV with csv-parse, decodes the HTML entities, maps year 0 to null, computes the normalised fields and writes in batches of 1,000 with bulkWrite updateOne({ isbn }, { $setOnInsert: doc }, { upsert: true })
- It upserts the librarian by email with $setOnInsert, with the credentials taken from the env variables LIBRARIAN_EMAIL and LIBRARIAN_PASSWORD

## 14. Testing

| Level | What | Tools |
|---|---|---|
| Unit | Brussels days, late-fee maths and cap, prefix keys, normalisation, CSV mapping, eligibility, backoff | Vitest |
| Integration | Services on a real replica set: 20 concurrent holds on 1 copy give exactly 1 hold, limit of 3 under concurrency, idempotent top-up, expiry vs pickup race, waitlist skip and promotion, late fees to purchase, outbox claim by 2 dispatchers | Vitest, mongodb-memory-server |
| HTTP | Auth flows, logout invalidation, role checks, validation errors | Supertest |
| Front-end | Search debounce and stale responses, hold button states, error mapping | React Testing Library |

CI runs lint, type check, tests and build for api and web on every pull request.

## 15. Delivery plan

Each step is one pull request into main. The steps are the following:

1. Scaffolding: workspaces, Docker Compose (replica set, Mailpit), API and web skeletons, CI
2. Catalogue: model, seed, search, librarian CRUD
3. Accounts: sign-up, login, sessions, password reset, deletion
4. Circulation and wallet: holds, waitlist, pickup, return, top-up, payments
5. Time: hold expiry, late fees, purchase, reminders, email outbox
6. Front-end, member screens
7. Front-end, librarian screens
8. README: run, test, API reference, decisions, AI usage, what is left out
