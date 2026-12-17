# Technical Design - Book Library Platform

Version 1, 2026-12-17. Implements [functional-design.md](functional-design.md); section numbers like "F7.2" point to it.

---

## 1. Architecture

```mermaid
flowchart LR
    Browser -->|HTTPS, same origin| Web[web: nginx + React SPA]
    Web -->|/api proxy| API[api: Express]
    API --> Mongo[(MongoDB replica set)]
    Worker[worker: jobs + email outbox] --> Mongo
    Worker -->|SMTP| Mailpit
    Seed[seed: one-shot] --> Mongo
```

| Service | Image | Role |
|---|---|---|
| `mongo` | `mongo:7` | Single-node replica set `rs0`. A replica set is required for multi-document transactions. |
| `seed` | api image, `node dist/seed.js` | Creates indexes, loads the CSV and the librarian, then exits. `api` and `worker` start after it completes. |
| `api` | `api/Dockerfile` | Stateless HTTP API. Several instances can run side by side. |
| `worker` | api image, `node dist/worker.js` | Time-driven jobs and email delivery. Safe to run in several instances. |
| `web` | `web/Dockerfile` | nginx serving the built SPA and proxying `/api` to `api`, so the browser sees one origin. |
| `mailpit` | `axllent/mailpit` | SMTP on 1025, web UI on 8025. |

No Redis and no message broker: MongoDB already gives atomic conditional updates, unique indexes, TTL indexes and transactions, which is all the coordination this system needs (sessions, idempotency, job claims, outbox). One fewer moving part to run and to explain. Section 11 lists when that stops being true.

## 2. Stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node.js 22 LTS, TypeScript strict | Brief. |
| HTTP | Express 5 | Brief; native async error handling. |
| Database | MongoDB 7 with the official `mongodb` driver | Brief. The driver, not Mongoose, so transactions, sessions and index options stay explicit. |
| Validation | Zod | One schema per request body and query, inferred types. |
| Time zones | Luxon | Brussels calendar days across DST. |
| Passwords | Node `crypto.scrypt` | Memory-hard, no native build in Docker. |
| Email | Nodemailer over SMTP | Mailpit locally, any SMTP in production. |
| Logging | pino | Structured JSON logs. |
| Front-end | React 18, Vite, TypeScript, React Router, TanStack Query | Query handles caching, cancellation of stale requests and refetch after mutations: the state handling the brief looks at. |
| Styling | Pico.css (classless) | Readable screens with no design work. |
| Tests | Vitest, Supertest, `mongodb-memory-server` (replica set), React Testing Library | Real Mongo transactions in tests. |
| CI | GitHub Actions | Lint, type check, tests and build on every pull request. |

## 3. Repository layout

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

Each module has `routes.ts` (HTTP), `service.ts` (rules, transactions), `repository.ts` (queries), `schemas.ts` (Zod). Files stay under 180 lines; a module grows by adding files, not lines.

## 4. Data model

Money is stored as integer euro cents everywhere. Instants are stored as UTC `Date`. Brussels calendar days are stored as `YYYY-MM-DD` strings.

### 4.1 `users`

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

Indexes: `{ email: 1 }` unique, partial on `email` of type string.

`balanceCents` and `commitments` live on the user so that one conditional `findOneAndUpdate` enforces the limit of 3 and the €3 balance rule atomically (5.1).

### 4.2 `sessions` and `passwordResets`

```ts
sessions:       { _id, tokenHash, userId, expiresAt, lastSeenAt, createdAt }
passwordResets: { _id, tokenHash, userId, expiresAt, usedAt: Date | null }
```

- The browser holds a random 32-byte token; the database holds only its SHA-256, so a database leak does not leak sessions.
- `{ tokenHash: 1 }` unique, `{ expiresAt: 1 }` TTL (`expireAfterSeconds: 0`), `{ userId: 1 }`.

### 4.3 `references`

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

Free copies = `copies - committed`. Holding a copy is one conditional `$inc` on `committed`.

### 4.4 `borrowings`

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

Indexes:

| Index | Purpose |
|---|---|
| `{ memberId: 1, referenceId: 1 }` unique, partial `{ active: true }` | Never two copies of the same reference, enforced by the database |
| `{ status: 1, holdExpiresAt: 1 }` | Hold expiry job |
| `{ status: 1, dueDate: 1 }` | Late fees and reminders |
| `{ memberId: 1, heldAt: -1 }` | Member history |
| `{ referenceId: 1, status: 1 }` | Desk and librarian history |

### 4.5 `waitlist`

```ts
{ _id, referenceId, memberId, status: "WAITING" | "PROMOTED" | "LEFT" | "CANCELLED", joinedAt, closedAt }
```

Indexes: `{ referenceId: 1, memberId: 1 }` unique partial `{ status: "WAITING" }`; `{ referenceId: 1, status: 1, joinedAt: 1, _id: 1 }` for the queue order; `{ memberId: 1, status: 1 }`.

### 4.6 `walletTransactions` and `payments`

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

Idempotency keys: `topup:{paymentId}`, `hold-fee:{borrowingId}`, `hold-refund:{borrowingId}`, `late-fee:{borrowingId}:{YYYY-MM-DD}`, `closure:{userId}`. The unique index on `idempotencyKey` makes every charge happen at most once, whoever retries it.

Indexes: `{ idempotencyKey: 1 }` unique, `{ memberId: 1, createdAt: -1 }`, `payments.{ paymentId: 1 }` unique.

### 4.7 `emailOutbox`

```ts
{
  _id, eventKey: string,         // unique, e.g. "hold-ready:{borrowingId}"
  userId, to, template, data,
  status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "DROPPED",
  attempts: number, nextAttemptAt: Date, lockedUntil: Date | null, lastError: string | null,
  createdAt, sentAt
}
```

Indexes: `{ eventKey: 1 }` unique, `{ status: 1, nextAttemptAt: 1 }`.

## 5. Consistency and concurrency

### 5.1 Placing a hold (F7.2)

One transaction (`session.withTransaction`, retried by the driver on transient errors and write conflicts):

1. `users.findOneAndUpdate({ _id, role: "MEMBER", commitments: { $lt: 3 }, balanceCents: { $gte: 300 } }, { $inc: { commitments: 1, balanceCents: -300 } })`. No match: read the user once to return the precise error (limit, negative balance, low balance).
2. `references.findOneAndUpdate({ _id, $expr: { $lt: ["$committed", "$copies"] } }, { $inc: { committed: 1 } })`. No match: `NO_COPY_AVAILABLE`.
3. Insert the borrowing (`HELD`, `holdExpiresAt = now + 48h`). A duplicate key on the partial unique index: `ALREADY_HAS_REFERENCE`.
4. Insert the `HOLD_FEE` transaction with `balanceAfterCents` from step 1.
5. Close the member's `WAITING` entry on that reference, if any.
6. Insert the `hold-ready:{borrowingId}` outbox email.

Any failure aborts the whole transaction: no half-charged member, no leaked copy. Two members racing for the last copy both reach step 2; MongoDB serialises the writes on the reference document, one transaction commits and the other retries, finds no copy and fails cleanly.

### 5.2 Releasing a copy and serving the waitlist (F7.3, F7.4, F7.5, F7.7)

Cancel, expiry and return share `releaseCopy(borrowing, newStatus)` inside a transaction:

1. Conditional status change `borrowings.updateOne({ _id, status: <expected> }, { $set: { status: newStatus, active: false, closedAt } })`. `modifiedCount === 0` means another request or instance already did it: stop, nothing else happens. This guard is what makes jobs safe on several instances.
2. `$inc: { committed: -1 }` on the reference, `$inc: { commitments: -1 }` on the member, plus the refund or fees of that transition.
3. `serveWaitlist(referenceId)`: read `WAITING` entries in `joinedAt, _id` order, in batches of 20; for each, try steps 1-6 of 5.1 for that member with `source: "WAITLIST"`. The first success ends the loop; failures (not eligible) leave the entry in place. If the batch is exhausted the copy stays free.

Raising `copies` on a reference also calls `serveWaitlist` once per new free copy.

### 5.3 Pickup and expiry race (F7.4, F7.6)

Pickup updates `{ _id, status: "HELD", holdExpiresAt: { $gt: now } }`. A hold past its expiry can never be collected, whether or not the expiry job has run. The expiry job uses `{ status: "HELD", holdExpiresAt: { $lte: now } }`. The two filters are disjoint, so the two never both succeed.

### 5.4 Librarian edits (F6.2)

- Lower copies: `updateOne({ _id, committed: { $lte: newCopies } }, { $set: { copies: newCopies } })`.
- Delete: in a transaction, `deleteOne({ _id, committed: 0 })`, then cancel its waitlist entries and queue their emails.

## 6. Catalogue search at 100M references

### 6.1 The problem

At 100M documents any query that scans documents is too slow: an unanchored `$regex`, `skip` pagination, or an index range followed by an in-memory sort of millions of matches. Mongo `$text` does not match prefixes, so it cannot serve search-as-you-type.

### 6.2 Prefix keys

At write time each title and author is normalised (NFKD, accents removed, lowercase, punctuation to spaces) and split into words. For every word, every prefix from 2 to 10 characters is stored in `titlePrefixes` or `authorPrefixes`:

```
"Harry Potter" -> ["ha","har","harr","harry","po","pot","pott","potte","potter"]
```

A typed prefix becomes an **equality** match on a multikey index, and equality keeps the index order of the next field:

| Index | Serves |
|---|---|
| `{ titlePrefixes: 1, sortKey: 1 }` | title, with or without author and year |
| `{ authorPrefixes: 1, sortKey: 1 }` | author only, with or without year |
| `{ year: 1, sortKey: 1 }` | year range only |

Query for `title = "harr pot", author = "rowl"`:

```js
{
  titlePrefixes: { $all: ["harr", "pot"] },   // longest word first: drives the index bounds
  authorPrefixes: "rowl",
  sortKey: { $gt: cursor }                     // keyset pagination
}
sort { sortKey: 1 }, limit 21                  // 21st row tells if there is a next page
```

MongoDB walks `titlePrefixes = "harr"` in `sortKey` order, checks the other conditions on each document and stops after 21 matches. The cost is the matches it reads, not the size of the collection. Words longer than 10 characters use their 10-character prefix in the index plus an anchored check on `titleNorm` for the full word.

Year-only searches use `{ year: 1, sortKey: 1 }` and are ordered by year, then title (F6.3); their cursor is `year + sortKey`.

### 6.3 Limits and the production path

- Index size: about 60 keys per reference. At 100M references that is billions of index entries, sized in the hundreds of GB, sharded on a hashed `_id`.
- The worst case is several common words that rarely appear together: the scan reads many documents before finding 21 matches. A per-query `maxTimeMS` (2 s) bounds it and the API answers with a "refine your search" error.
- With more time the search moves to Atlas Search or OpenSearch with an edge n-gram analyser, fed from MongoDB change streams. Same API contract, ranked results.
- `api/scripts/generate-catalogue.ts` loads N synthetic references and prints `explain("executionStats")` for typical queries, to show `totalDocsExamined` stays close to the page size.

## 7. Time

### 7.1 Clock

All rules read time through `Clock.now()`. Production uses the system clock; tests use a fake clock moved by hand. No rule calls `new Date()` directly.

### 7.2 Brussels days

`shared/brussels-time.ts`:

- `brusselsDay(instant): string` gives the `YYYY-MM-DD` of the instant in `Europe/Brussels`.
- `addDays(day, n): string` does calendar arithmetic, DST-proof.
- `lateDays(dueDate, instant) = max(0, daysBetween(dueDate, brusselsDay(instant)))`: a book due on `2026-03-10` is 1 day late from `2026-03-11T00:00` Brussels time onward.

Due date at pickup: `addDays(brusselsDay(pickedUpAt), 21)`.

## 8. Jobs (worker)

Each job runs in a loop with a fixed interval and processes items through conditional updates, so two workers never double-process an item. No leader election.

| Job | Interval | Query | Action |
|---|---|---|---|
| Hold expiry | 30 s | `status HELD, holdExpiresAt <= now` | `releaseCopy(EXPIRED)`, `hold-expired` email |
| Late fees | 5 min | `status ON_LOAN, dueDate < today` | Charge each missing late day (8.1) |
| Due-soon reminders | 5 min | `status ON_LOAN, dueDate <= today + 2, dueDate >= today, dueSoonQueued false` | Queue `due-soon:{id}`, set flag |
| Overdue reminders | 5 min | `status ON_LOAN, dueDate <= today - 7, overdueQueued false` | Queue `overdue-7d:{id}`, set flag |
| Outbox dispatcher | 2 s | see 9 | Send emails |

### 8.1 Charging late fees

For one loan, in a transaction:

1. `days = lateDays(dueDate, now)`; for each day `lateDaysCharged + 1 .. days`, the fee is `min(20, retailPriceCents - lateFeesCents)` cents.
2. Insert a `LATE_FEE` transaction per day with key `late-fee:{id}:{day}`, `$inc` the balance (no lower bound: late fees may go negative).
3. Update the loan with `{ _id, lateDaysCharged: <read value> }` as filter, so a concurrent run fails and retries.
4. When `lateFeesCents` reaches `retailPriceCents`: status `PURCHASED`, `active false`, `$inc: { copies: -1, committed: -1 }` on the reference, `commitments -1` on the member. No waitlist serving.

The same function runs at return before `releaseCopy(RETURNED)`, so the result never depends on when the job last ran. Loans more than 100 days late are capped in one pass.

## 9. Email delivery

1. Business transactions insert outbox rows in the same transaction as the change. The email exists if and only if the event happened. A duplicate `eventKey` is ignored, which makes "once per event" a database guarantee.
2. The dispatcher claims one row at a time: `findOneAndUpdate({ status: "PENDING", nextAttemptAt: { $lte: now } } or { status: "SENDING", lockedUntil: { $lt: now } }, { status: "SENDING", lockedUntil: now + 60s, $inc: { attempts: 1 } })`.
3. Deleted recipient: `DROPPED`. Otherwise send over SMTP with `Message-ID: <{eventKey}@library.local>`.
4. Success: `SENT`. Failure: `PENDING` with `nextAttemptAt = now + 30s * 2^(attempts-1)`; after 8 attempts `FAILED` and an error log.
5. A worker that crashes mid-send leaves a `SENDING` row whose lock expires; another worker picks it up.

Guarantee: no event is lost and no event is sent twice in normal operation. The only duplicate is a crash after the SMTP server accepted the message and before `SENT` is written; the stable `Message-ID` lets a provider deduplicate it. Exactly-once over SMTP is not possible, and the README says so.

## 10. Security

| Area | Measure |
|---|---|
| Sessions | Cookie `sid`, `HttpOnly`, `SameSite=Lax`, `Secure` outside local; 7-day sliding expiry, `lastSeenAt` refreshed at most once a minute. Logout deletes the row. |
| CSRF | Same-origin SPA; state-changing requests must carry `Content-Type: application/json` and a matching `Origin`. |
| Passwords | scrypt (N=2^15, r=8, p=1), random salt, `timingSafeEqual`. |
| Enumeration | Same login error for unknown email and wrong password; same reset answer for every email. |
| Reset tokens | 32 random bytes, SHA-256 stored, 1 hour, single use, older tokens deleted on a new request, all sessions deleted on reset. |
| Rate limiting | `express-rate-limit` on login, sign-up and reset (per IP, in memory, per instance). |
| Input | Zod on every body, params and query; unknown keys rejected; regex input escaped. |
| Payment callback | HMAC-SHA256 of the body with a shared secret in `X-Signature`, compared in constant time. |
| Authorisation | `requireRole("MEMBER" | "LIBRARIAN")` middleware; members only ever read their own data. |
| Headers | `helmet`. |

## 11. API

Base path `/api/v1`. JSON in and out. Errors: `{ "error": { "code": "NO_COPY_AVAILABLE", "message": "...", "details": {} } }` with 400 (validation), 401, 403, 404, 409 (business rule), 422, 429.

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/signup` | public | Create member, start session |
| POST | `/auth/login` | public | Start session |
| POST | `/auth/logout` | any | End session |
| GET | `/auth/me` | any | Current user, balance, commitments |
| POST | `/auth/password-reset/request` | public | Send reset email |
| POST | `/auth/password-reset/confirm` | public | Set new password |
| DELETE | `/account` | member | Delete own account (password in body) |
| GET | `/references` | any | Search: `title`, `author`, `yearFrom`, `yearTo`, `cursor` |
| GET | `/references/:id` | any | Details, free copies, my status on it |
| POST | `/references` | librarian | Add |
| PATCH | `/references/:id` | librarian | Edit |
| DELETE | `/references/:id` | librarian | Delete |
| POST | `/references/:id/holds` | member | Place hold |
| POST | `/references/:id/waitlist` | member | Join waitlist |
| DELETE | `/references/:id/waitlist` | member | Leave waitlist |
| GET | `/me/borrowings` | member | Own holds, loans, waitlist, history |
| POST | `/borrowings/:id/cancel` | member | Cancel own hold |
| GET | `/desk/borrowings` | librarian | Active holds and loans by `email` or `isbn` |
| POST | `/borrowings/:id/pickup` | librarian | Confirm pickup |
| POST | `/borrowings/:id/return` | librarian | Record return |
| GET | `/borrowings` | librarian | Everyone's history, filters `email`, `isbn`, `status`, `cursor` |
| GET | `/me/wallet` | member | Balance and transactions (cursor) |
| POST | `/me/wallet/top-ups` | member | Create a payment, returns `paymentId` |
| POST | `/payments/callback` | provider (HMAC) | Payment succeeded, idempotent on `paymentId` |
| POST | `/mock-provider/pay/:paymentId` | member | Simulates the provider: calls the callback twice |

The README carries the full reference with request and response examples.

## 12. Front-end

- **Server state** lives in TanStack Query only. Query keys: `["me"]`, `["references", filters]`, `["reference", id]`, `["borrowings"]`, `["wallet"]`, `["desk", query]`. Mutations invalidate exactly the keys they affect (a hold invalidates `reference`, `borrowings`, `me`).
- **Search as you type**: filters live in the URL; a 250 ms debounce feeds `useInfiniteQuery`; TanStack passes an `AbortSignal` to `fetch`, so an older request is cancelled and can never overwrite a newer result. `placeholderData: keepPreviousData` avoids flicker.
- **Session**: `["me"]` loads at start; a 401 anywhere clears the cache and routes to login. Routes are guarded by role.
- **Business errors**: the API `code` maps to a message next to the action; a `409` refetches the affected queries, so the page shows the real state after a race.
- **Late fees as they build up**: "My loans" shows the fees already charged (same numbers as the wallet) and refetches every minute while open.

## 13. Seed

- Runs as the `seed` service before `api` and `worker`; idempotent, so every `docker compose up` runs it.
- Creates all indexes, then streams the CSV with `csv-parse`, decodes HTML entities, maps year `0` to `null`, computes normalised fields, and writes in batches of 1,000 with `bulkWrite` `updateOne({ isbn }, { $setOnInsert: doc }, { upsert: true })`.
- Upserts the librarian by email with `$setOnInsert`, credentials from env (`LIBRARIAN_EMAIL`, `LIBRARIAN_PASSWORD`).

## 14. Testing

| Level | What | Tools |
|---|---|---|
| Unit | Brussels days, late-fee maths and cap, prefix keys, normalisation, CSV mapping, eligibility, backoff | Vitest |
| Integration | Services on a real replica set: 20 concurrent holds on 1 copy give exactly 1 hold; limit of 3 under concurrency; idempotent top-up; expiry vs pickup race; waitlist skip and promotion; late fees to purchase; outbox claim by 2 dispatchers | Vitest, `mongodb-memory-server` |
| HTTP | Auth flows, logout invalidation, role checks, validation errors | Supertest |
| Front-end | Search debounce and stale responses, hold button states, error mapping | React Testing Library |

CI runs lint, type check, tests and build for `api` and `web` on every pull request.

## 15. Delivery plan

Each step is one pull request into `main`.

1. Scaffolding: workspaces, Docker Compose (replica set, Mailpit), API and web skeletons, CI.
2. Catalogue: model, seed, search, librarian CRUD.
3. Accounts: sign-up, login, sessions, password reset, deletion.
4. Circulation and wallet: holds, waitlist, pickup, return, top-up, payments.
5. Time: hold expiry, late fees, purchase, reminders, email outbox.
6. Front-end, member screens.
7. Front-end, librarian screens.
8. README: run, test, API reference, decisions, AI usage, what is left out.
