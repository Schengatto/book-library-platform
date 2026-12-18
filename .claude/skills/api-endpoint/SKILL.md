---
name: api-endpoint
description: Use when adding or changing an HTTP endpoint or an api module. Covers the flat and layered module layouts, Zod strict validation, AppError and the error envelope, requireRole, and the endpoint table of the technical design.
---

# API endpoint

Sources: TD 3 (layout), 10 (security), 11 (endpoints and errors). Base path `/api/v1`.

## Module layout

- Flat modules (`auth`, `accounts`, `catalogue`, `notifications`): `routes.ts` (HTTP), `service.ts` (rules, transactions), `repository.ts` (queries), `schemas.ts` (Zod).
- Layered modules (`circulation`, `wallet`):
  - `domain/`: pure functions and types, no Mongoose or Express import.
  - `application/`: command services open transactions; query services only read.
  - `infrastructure/`: Mongoose repositories, outbox publisher.
  - `http/`: Express routes and Zod schemas.
- Every file with logic stays under 180 lines. Split by responsibility.
- `app.ts` builds the Express app; `server.ts` and `worker.ts` are thin wiring.

## Steps for an endpoint

1. Find the row in the TD 11 table: method, path, role, purpose. Do not invent routes.
2. Write the Zod schemas for body, params and query. Use `.strict()` on all three so unknown keys are rejected.
3. Write the service function: rules and transaction. Throw `AppError` for every failure.
4. Write the repository function if a new query is needed.
5. Write the route: validate, call the service, answer. No rule in the route.
6. Guard the route with `requireRole("MEMBER")` or `requireRole("LIBRARIAN")`, or leave public only where the table says public. Members read only their own data.

## Errors

- `AppError(code, status, message, details)` from `shared/errors`. The `errorHandler` returns `{ "error": { "code", "message", "details" } }` and, in production, no stack and no original message.
- Zod failure becomes `VALIDATION_ERROR` (400). Bad JSON becomes `MALFORMED_JSON` (400). Unknown route or entity: `NOT_FOUND` (404). Other client errors of the body parser: `BAD_REQUEST` (400), `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415). Anything else: `INTERNAL_ERROR` (500).
- Business-rule failures are 409 with the codes listed in the `domain-rules` skill.
- Express 5 handles async errors natively: do not wrap handlers in try/catch only to forward.

## Security checklist for a new route

- State-changing requests carry `Content-Type: application/json` and a matching `Origin` (CSRF rule, TD 10).
- Rate limit applies to login, sign-up and reset.
- Regex input from the user is escaped.
- Logs never contain cookies, passwords or tokens.
- The payment callback reads the raw body and checks HMAC (TD 10).

## Tests

Add an HTTP test with Supertest for auth, role and validation behaviour. Rules go to unit or BDD tests; see the `testing` skill.
