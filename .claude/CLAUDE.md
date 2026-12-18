# Book Library Platform - agent instructions

Library platform: members search the catalogue, place holds, borrow, pay late fees from a wallet. Librarians run the desk. Two npm workspaces: `api` (Express, MongoDB, BullMQ worker) and `web` (React, Vite). Runtime is Node 26 (`.nvmrc`), TypeScript strict.

## Where the truth lives

- `docs/functional-design.md` (FD): rules and screens. Business behaviour is decided here.
- `docs/technical-design.md` (TD): architecture, data model, concurrency, API, security, tests. Technical behaviour is decided here.
- `README.md`: assumptions, design decisions, how to run.
- `docs/wireframes/`, `docs/diagrams/`: screens and diagrams.

The code follows these documents. If code and document disagree, stop and report it; never change a rule silently.

## Repository map

```
api/
  src/
    app.ts, server.ts, worker.ts, seed.ts   entry points, thin wiring only
    config/          env parsing (Zod)
    shared/          http, db, domain, errors, logging, queue, clock, process (graceful shutdown), brussels-time.ts
      domain/        value objects Money and BrusselsDay
    modules/
      auth/ accounts/ catalogue/ notifications/   flat: routes.ts, service.ts, repository.ts, schemas.ts
      circulation/ wallet/                        layered: domain/ application/ infrastructure/ http/
      dev/           time travel routes, only with FEATURE_TIME_TRAVEL
    jobs/            job schedulers and their handlers
  features/          Gherkin scenarios and step definitions (sibling of src)
  test/
web/
  src/
    app/ api/ features/ components/ test/
docs/                FD, TD, diagrams, wireframes
.claude/             this file, skills/, agents/
docker-compose.yml, .env.example, .github/workflows/ci.yml
```

## Commands

Run from the repository root.

- `npm run lint`: ESLint on api and web.
- `npm run typecheck`: tsc without emit on api and web.
- `npm test`: unit, integration, HTTP and front-end tests.
- `npm run test:guards`: code-reading guards (file length, Date, forbidden imports).
- `npm run test:bdd`: Cucumber scenarios against the application layer.
- `npm run build`: build api and web.
- `docker compose up`: full stack (api, worker, web, MongoDB replica set, Redis, Mailpit). `docker compose down` stops it.

Run only the test files you wrote or changed while working on a task. The full suite runs once at the end, through `gate-runner`.

## Code rules

- Every source file with logic stays under 180 lines. Split by responsibility into files and folders. Markdown, data and config are exempt.
- No code comments. Names carry the meaning. Exceptions: a high-complexity function, and a public API of a shareable package.
- Names, files and identifiers are in English.
- Descriptive names. Guard clauses and early returns. No `if` inside `for` inside `if`; extract a small helper instead.
- No redundant loops. No misplaced conditions.
- `domain/` folders are pure: functions and types, no Mongoose, Express or I/O import.
- Business logic lives in `service.ts` or the application layer; routes only parse, call, answer.
- New or changed code comes with unit tests. Each rule is tested in one place only.
- Conventional Commits. One commit per task.

## Money

Amounts are integer cents everywhere: fields end in `Cents`. No floats, no decimals, no rounding. Format euros only at the edge (web, emails). The Money value object lives in `shared/domain`.

## Wallet ledger

- `walletTransactions` is append-only: the wallet repository exposes insert and read only. Never update or delete a transaction.
- A correction is a new transaction of opposite sign with the same cause, example `HOLD_FEE_REFUND`.
- `balanceCents` on the user is a cache of the ledger, updated in the same transaction as the insert. On a mismatch the ledger wins and the cache is rebuilt.
- Every charge carries a unique `idempotencyKey` (TD 4.6).

## Time

- Business rules read time only through `BusinessClock.now()` (hold expiry, due dates, late days, reminders, purchase). Sessions, reset tokens, TTL and rate limits use the real clock.
- Never call `new Date()` or `Date.now()` in application code; a lint rule and `test:guards` fail on it. Only the clock files may.
- Brussels calendar days go only through `api/src/shared/brussels-time.ts` (`brusselsDay`, `addDays`, `lateDays`). It is the only file that touches Temporal.
- Tests use `FakeClock` moved by hand.

## Errors

The API answers errors with this envelope (TD 11): `{ "error": { "code", "message", "details" } }`. In production there is no stack and no original message. Throw `AppError(code, status, message, details)`; `errorHandler` maps it.

- Infrastructure codes: `VALIDATION_ERROR` (400, Zod `.strict()`), `MALFORMED_JSON` (400), `NOT_FOUND` (404), `BAD_REQUEST` (400, other client errors of the body parser), `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `INTERNAL_ERROR` (500).
- Business codes (409): `LIMIT_REACHED`, `BALANCE_TOO_LOW`, `NO_COPY_AVAILABLE`, `ALREADY_HAS_REFERENCE`, `ALREADY_WAITING`, `HOLD_EXPIRED`, `LOAN_PURCHASED`, `COPY_AVAILABLE`.
- Statuses allowed: 400, 401, 403, 404, 409, 413, 415, 422, 429, 500, and 503 only for `GET /health` (plain `{ status }` body, not the envelope).

## Git rules

- Work on a feature branch and open a pull request. Never push to `main`.
- Agents never merge. Only the repository owner (Enrico) merges.
- Stage files by explicit path. No `git add -A`.
- No co-author trailer and no tool attribution line in commits, PRs, issues or docs.
- No secrets in commits. `.env` stays ignored; `.env.example` holds placeholders.
- Scratch files go in `.tmp/` (ignored).

## AI usage convention

Every agent output that is challenged, corrected or rejected is logged as a comment on the board task, starting with `ai-usage:`. Say what the agent produced, what was wrong, and what was done. These comments are the source of `docs/ai-usage.md`.

## Skills (`.claude/skills/`)

- `domain-rules`: circulation and wallet invariants, error codes.
- `mongo-persistence`: transactions, conditional updates, lean reads, indexes, idempotency, outbox.
- `api-endpoint`: module layout, Zod, AppError, requireRole.
- `testing`: test levels, FakeClock, InMemoryJobQueue, MongoMemoryReplSet, fast-check, BDD, ledger check.

## Agents (`.claude/agents/`)

- `reviewer`: read-only review of a diff against FD, TD and this file; findings as `file:line` with severity.
- `security-reviewer`: read-only review against the TD section 10 checklist.
- `test-writer`: writes the tests of a story following the `testing` skill and runs only those files.
