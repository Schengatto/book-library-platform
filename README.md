# Book Library Platform

Interview case: an online platform where members of the Royal Library of Belgium search the catalogue, hold and borrow books and manage a wallet, and librarians manage the catalogue and the front desk.

- Brief: [resources/interview-case-book-library-platform.pdf](resources/interview-case-book-library-platform.pdf)
- Functional design: [docs/functional-design.md](docs/functional-design.md)
- Technical design: [docs/technical-design.md](docs/technical-design.md)
- AI usage: [docs/ai-usage.md](docs/ai-usage.md)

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

The endpoints are described in the chapter [API reference](#api-reference) and the use of AI tools in [docs/ai-usage.md](docs/ai-usage.md).

## Librarian account

The platform has no screen to create a librarian, so the seed creates one at the first start, as described in [chapter 5.4 of the functional design](docs/functional-design.md#54-librarians). The credentials are read from the environment variables `LIBRARIAN_EMAIL` and `LIBRARIAN_PASSWORD`, and without a `.env` file they default to the following values:

```
LIBRARIAN_EMAIL=librarian@library.local
LIBRARIAN_PASSWORD=change-me
```

These values are local defaults only, and they should be changed before any deploy shared with other people. To use other credentials, set the two variables in a `.env` file at the repository root (copy `.env.example`) before the first start, like in the next example, or export them in the shell that runs `docker compose`:

```
$ cp .env.example .env
$ docker compose up -d --build --wait
```

The librarian is created by `prepare-db`, which runs at every start of the stack and inserts the account only when its email does not exist yet. For this reason a new password has no effect on a database that was already started once, and a new email adds a second librarian. In that case run `docker compose down -v` to remove the data, or change the password of the existing librarian with the Forgot password link, which works for librarians as for members. A librarian logs in from the same page as the members and then sees the desk, the history and the catalogue management in the menu.

## API reference

The api answers under the base path `/api/v1`, with JSON requests and responses. In the Docker Compose stack the browser, and every example of this chapter except the payment callback, reaches it through nginx at `http://localhost:8080/api/v1`, so the web app and the api share one origin, while the callback of the example was sent directly to the api. The signatures of the endpoints and the rules behind them are in [chapter 11 of the technical design](docs/technical-design.md#11-api), while this chapter shows how to call them.

### Session and same-origin rules

Signup and login answer with a session cookie, named `sid` over http and `__Host-sid` when `APP_BASE_URL` is https, which is `HttpOnly` and `SameSite=Lax`. The session expires after 7 days without activity and 30 days after the login in any case, and logout, a password reset and an account deletion end it. In order to keep the cookie, the examples use a cookie jar of curl with `-c` to write it and `-b` to send it.

Every request with a method other than GET, HEAD and OPTIONS should carry the header `Origin` equal to the origin of `APP_BASE_URL` (`http://localhost:8080` by default) and the header `Content-Type: application/json`, even when the body is empty. A wrong origin is answered with 403 `FORBIDDEN` and a wrong content type with 415 `UNSUPPORTED_MEDIA_TYPE`. The only endpoint outside this rule is `POST /payments/callback`, which is called by the payment provider and not by a browser, so it has no cookie and no origin, and it is authenticated by an HMAC instead. It still needs the header `Content-Type: application/json`, because the api reads the raw body for the signature only with that type. The signature is the SHA-256 HMAC, in hexadecimal, of the text `{timestamp}.{raw body}` with the key `PAYMENT_WEBHOOK_SECRET`, sent in the headers `X-Timestamp` (unix seconds, accepted within 5 minutes) and `X-Signature`, and a wrong one is answered with 401 `UNAUTHENTICATED`.

The amounts are integer cents in the fields that end with `Cents`, the dates are ISO strings in UTC, except `dueDate`, which is a Brussels calendar day as `YYYY-MM-DD`. The lists that can be long (search, history, wallet) answer with `nextCursor`, which is `null` on the last page, and the next page is requested by sending it back in the query parameter `cursor`.

### Error envelope

Every error has the same shape, with a stable `code` that a client can switch on, a `message` for a person and a `details` object that is empty unless the code says otherwise. In production there is no stack and no original message. Example, an ISBN already in the catalogue:

```
POST /api/v1/references
{"isbn":"9780306406157","title":"The Pragmatic Reader","author":"Jane Doe","publisher":"Library Press","year":2020,"retailPriceCents":1800,"copies":1}

409 Conflict
{"error":{"code":"ISBN_TAKEN","message":"ISBN already in the catalogue","details":{"field":"isbn"}}}
```

The status is one of 400, 401, 403, 404, 409, 413, 415, 422, 429 and 500, and only `GET /health` may answer 503, with a plain `{ "status": "unavailable" }` body and not the envelope. The codes are the following:

| Code | Status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Body, query or path that does not pass the schema, with the issues in `details` |
| `MALFORMED_JSON` | 400 | Body that is not valid JSON |
| `BAD_REQUEST` | 400 | Other client errors of the body parser |
| `UNAUTHENTICATED` | 401 | No valid session, or a payment callback with a wrong signature |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password at login |
| `FORBIDDEN` | 403 | Wrong role, or an `Origin` that does not match on a state-changing request |
| `WRONG_PASSWORD` | 403 | Account deletion with a wrong password |
| `NOT_FOUND` | 404 | Unknown path, reference, borrowing or payment |
| `LIMIT_REACHED` | 409 | The member already has 3 active holds and loans |
| `BALANCE_TOO_LOW` | 409 | A hold needs a balance of at least €3.00 |
| `NO_COPY_AVAILABLE` | 409 | Hold on a reference without a free copy |
| `ALREADY_HAS_REFERENCE` | 409 | The member already has a hold or a loan of that reference |
| `ALREADY_WAITING` | 409 | The member already waits for that reference |
| `COPY_AVAILABLE` | 409 | Join of a waitlist while a copy is free |
| `HOLD_EXPIRED` | 409 | Cancel or pickup of a hold past its expiry |
| `LOAN_PURCHASED` | 409 | Return of a loan already purchased by late fees |
| `PAYMENT_MISMATCH` | 409 | Payment callback with a known `paymentId` and another amount |
| `ISBN_TAKEN` | 409 | Add of a reference with an ISBN already present, `details.field` is `isbn` |
| `COPIES_BELOW_COMMITTED` | 409 | Copies lowered below the active holds and loans, with `details` `field` and `committed` |
| `REFERENCE_IN_USE` | 409 | Delete of a reference with active holds or loans |
| `EMAIL_TAKEN` | 409 | Signup with an email already used, `details.field` is `email` |
| `RESET_LINK_INVALID` | 409 | Reset confirm with a token unknown, expired or already used |
| `HAS_COMMITMENTS` | 409 | Account deletion with active holds or loans, with `details.commitments` |
| `NEGATIVE_BALANCE` | 409 | Account deletion with a negative balance, with `details.amountToTopUpCents` |
| `PAYLOAD_TOO_LARGE` | 413 | Body over the limit |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | `Content-Type` is not `application/json` |
| `REFINE_SEARCH` | 422 | Search without a usable word and without a year range, or too slow |
| `RATE_LIMITED` | 429 | Too many requests on an auth route or on account deletion, with the header `Retry-After` |
| `INTERNAL_ERROR` | 500 | Unexpected error |

### Endpoints

The roles are public (no session), any (member or librarian), member and librarian. The table lists every endpoint, and the paragraphs after it show one request and its response for each one.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/health` | public | Healthcheck of Docker Compose, 200 when MongoDB answers a ping |
| POST | `/auth/signup` | public | Create a member and start the session |
| POST | `/auth/login` | public | Start the session |
| POST | `/auth/logout` | any | End the session |
| GET | `/auth/me` | any | Current user, balance and commitments |
| POST | `/auth/password-reset/request` | public | Send the reset email |
| POST | `/auth/password-reset/confirm` | public | Set a new password |
| DELETE | `/account` | member | Delete the own account, password in the body |
| GET | `/references` | any | Search by `title`, `author`, `yearFrom`, `yearTo` and `cursor` |
| GET | `/references/:id` | any | Details, free copies and the status of the caller on it |
| POST | `/references` | librarian | Add a reference |
| PATCH | `/references/:id` | librarian | Edit a reference |
| DELETE | `/references/:id` | librarian | Delete a reference |
| POST | `/references/:id/holds` | member | Place a hold |
| POST | `/references/:id/waitlist` | member | Join the waitlist |
| DELETE | `/references/:id/waitlist` | member | Leave the waitlist |
| GET | `/me/borrowings` | member | Own holds, loans, waitlist and history |
| POST | `/borrowings/:id/cancel` | member | Cancel an own hold |
| GET | `/desk/borrowings` | librarian | Active holds and loans by `email` or `isbn` |
| POST | `/borrowings/:id/pickup` | librarian | Confirm the pickup |
| POST | `/borrowings/:id/return` | librarian | Record the return |
| GET | `/borrowings` | librarian | History of everyone, filters `email`, `isbn`, `status` and `cursor` |
| GET | `/me/wallet` | member | Balance and lines, late fees grouped per loan, `lateFeesOf=:borrowingId` for the daily rows |
| POST | `/me/wallet/top-ups` | member | Create a payment and return its `paymentId` |
| POST | `/payments/callback` | provider (HMAC) | Payment succeeded, idempotent on `paymentId` |
| POST | `/mock-provider/pay/:paymentId` | member | Simulates the provider, which calls the callback twice |
| GET | `/dev/clock` | librarian, dev only | Current offset and business time |
| POST | `/dev/clock` | librarian, dev only | Advance the business clock by days or hours |

The examples come from a real run of the stack with `FEATURE_TIME_TRAVEL=true`, so the values are real and the ids will differ on another database. Long arrays are cut with `...` and nothing else is changed. The headers of a response that do not matter here are left out.

#### Health and session

`GET /health` answers without a session.

```
GET /api/v1/health

200 OK
{"status":"ok"}
```

`POST /auth/signup` creates a member with a password of at least 10 characters and starts the session.

```
POST /api/v1/auth/signup
{"email":"anna.peeters@example.be","password":"correct-horse-battery"}

201 Created
Set-Cookie: sid=bdMP2GoX4QyusjX9TXPcX1qgG8nz6_RxCv-6y-BrI6I; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax

{"id":"6b2838a68c62a0dbb8d1bdbf","email":"anna.peeters@example.be","role":"MEMBER","balanceCents":0,"commitments":0}
```

`POST /auth/login` starts the session of a member or of the librarian.

```
POST /api/v1/auth/login
{"email":"librarian@library.local","password":"change-me"}

200 OK
Set-Cookie: sid=amSDc5aq3qu5l_LnyXPIvc-X2__qTXNfMsE6eAEz_U0; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax

{"id":"6b26a792b25666fce3e3dec8","email":"librarian@library.local","role":"LIBRARIAN","balanceCents":0,"commitments":0}
```

`GET /auth/me` returns the user of the session with the cached balance and the number of active holds and loans (`commitments`). Without a valid session the answer is the 401 below.

```
GET /api/v1/auth/me

200 OK
{"id":"6b2838a68c62a0dbb8d1bdbf","email":"anna.peeters@example.be","role":"MEMBER","balanceCents":0,"commitments":0}
```

```
GET /api/v1/auth/me

401 Unauthorized
{"error":{"code":"UNAUTHENTICATED","message":"Authentication required","details":{}}}
```

`POST /auth/logout` ends the session and clears the cookie.

```
POST /api/v1/auth/logout
{}

204 No Content
Set-Cookie: sid=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax
```

#### Password reset and account

`POST /auth/password-reset/request` answers 202 whether the email exists or not, and sends the reset email when it does. The token is in the link of the email, in Mailpit.

```
POST /api/v1/auth/password-reset/request
{"email":"carl.dubois@example.be"}

202 Accepted
{}
```

`POST /auth/password-reset/confirm` sets the new password with the token of the link, which works once and ends all the sessions of the account.

```
POST /api/v1/auth/password-reset/confirm
{"token":"2XR7iUE-k2YTggnQzfgqpeI791WbPeZh0o3EvpClpYs","password":"another-long-password"}

204 No Content
```

`DELETE /account` deletes the own account after the password is typed again, and refuses with `HAS_COMMITMENTS` or `NEGATIVE_BALANCE` when the member has to settle something first.

```
DELETE /api/v1/account
{"password":"another-long-password"}

204 No Content
Set-Cookie: sid=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax
```

#### Catalogue

`GET /references` searches by word prefix on title and author, with an optional range of years, ordered by title.

```
GET /api/v1/references?title=harry%20potter&yearFrom=1998&yearTo=2005

200 OK
{"items":[{"id":"6b26a797b25666fce3e3f3be","isbn":"0439064864","title":"Harry Potter and the Chamber of Secrets (Book 2)","author":"J. K. Rowling","year":1999,"copies":4,"freeCopies":4},{"id":"6b26a796b25666fce3e3ea22","isbn":"0439064872","title":"Harry Potter and the Chamber of Secrets (Book 2)","author":"J. K. Rowling","year":2000,"copies":4,"freeCopies":4},...],"nextCursor":null}
```

`GET /references/:id` returns the details of a reference with the free copies and the holds or waitlist entry of the caller on it (`myBorrowing` and `myWaitlist`).

```
GET /api/v1/references/6b2838df8c62a0dbb8d1bdc5

200 OK
{"id":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","year":2020,"publisher":"Library Press","retailPriceCents":1800,"copies":1,"committed":0,"freeCopies":1,"myBorrowing":null,"myWaitlist":null}
```

`POST /references` adds a reference, with the ISBN as the natural key. The fields `publisher`, `year`, `retailPriceCents` (default 2000) and `copies` (default 4) are optional.

```
POST /api/v1/references
{"isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","publisher":"Library Press","year":2020,"retailPriceCents":1800,"copies":1}

201 Created
{"id":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","year":2020,"publisher":"Library Press","retailPriceCents":1800,"copies":1,"committed":0,"freeCopies":1}
```

`PATCH /references/:id` changes any of `title`, `author`, `publisher`, `year`, `retailPriceCents` and `copies`, while the ISBN cannot be edited.

```
PATCH /api/v1/references/6b2838df8c62a0dbb8d1bdc5
{"retailPriceCents":2000}

200 OK
{"id":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","year":2020,"publisher":"Library Press","retailPriceCents":2000,"copies":1,"committed":0,"freeCopies":1}
```

`DELETE /references/:id` deletes a reference without active holds or loans and cancels its waitlist with an email to each member.

```
DELETE /api/v1/references/6b2838df8c62a0dbb8d1bdc5

204 No Content
```

#### Holds, waitlist and loans

`POST /references/:id/holds` places a hold for 48 hours, charges the fee of €3.00 and queues the email hold ready.

```
POST /api/v1/references/6b2838df8c62a0dbb8d1bdc5/holds
{}

201 Created
{"id":"6b2838ea8c62a0dbb8d1bdc6","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"HELD","source":"ONLINE","heldAt":"2026-12-20T20:22:02.486Z","holdExpiresAt":"2026-12-22T20:22:02.486Z","pickedUpAt":null,"dueDate":null,"closedAt":null,"lateDaysPosted":0,"lateFeesCents":0}
```

`POST /references/:id/waitlist` puts the member in the waitlist of a reference without free copies, and the join is the consent to the automatic hold with its charge.

```
POST /api/v1/references/6b2838df8c62a0dbb8d1bdc5/waitlist
{}

201 Created
{"referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"WAITING","position":1,"joinedAt":"2026-12-20T20:22:03.752Z"}
```

`DELETE /references/:id/waitlist` removes the member from the waitlist.

```
DELETE /api/v1/references/6b2838df8c62a0dbb8d1bdc5/waitlist

204 No Content
```

`GET /me/borrowings` returns the active holds, the loans, the waitlist entries and the history of the member.

```
GET /api/v1/me/borrowings

200 OK
{"holds":[{"id":"6b2838ea8c62a0dbb8d1bdc6","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"HELD","source":"ONLINE","heldAt":"2026-12-20T20:22:02.486Z","holdExpiresAt":"2026-12-22T20:22:02.486Z","pickedUpAt":null,"dueDate":null,"closedAt":null,"lateDaysPosted":0,"lateFeesCents":0}],"loans":[],"history":{"items":[],"nextCursor":null},"waitlist":[],"pastWaitlist":[]}
```

`POST /borrowings/:id/cancel` cancels an own hold before its expiry and refunds the fee.

```
POST /api/v1/borrowings/6b2839028c62a0dbb8d1bdcb/cancel
{}

200 OK
{"id":"6b2839028c62a0dbb8d1bdcb","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"CANCELLED","source":"ONLINE","heldAt":"2026-12-20T20:22:26.437Z","holdExpiresAt":"2026-12-22T20:22:26.437Z","pickedUpAt":null,"dueDate":null,"closedAt":"2026-12-20T20:22:27.218Z","lateDaysPosted":0,"lateFeesCents":0}
```

#### Desk and history

`GET /desk/borrowings` finds the active holds and loans by member `email` or by `isbn`.

```
GET /api/v1/desk/borrowings?email=anna.peeters@example.be

200 OK
{"holds":[{"id":"6b2838ea8c62a0dbb8d1bdc6","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"HELD","source":"ONLINE","heldAt":"2026-12-20T20:22:02.486Z","holdExpiresAt":"2026-12-22T20:22:02.486Z","pickedUpAt":null,"dueDate":null,"closedAt":null,"lateDaysPosted":0,"lateFeesCents":0,"memberEmail":"anna.peeters@example.be","lateDays":0}],"loans":[]}
```

`POST /borrowings/:id/pickup` confirms the pickup of a hold and sets the due date 21 days later.

```
POST /api/v1/borrowings/6b2838ea8c62a0dbb8d1bdc6/pickup
{}

200 OK
{"id":"6b2838ea8c62a0dbb8d1bdc6","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"ON_LOAN","source":"ONLINE","heldAt":"2026-12-20T20:22:02.486Z","holdExpiresAt":"2026-12-22T20:22:02.486Z","pickedUpAt":"2026-12-20T20:22:17.866Z","dueDate":"2027-01-10","closedAt":null,"lateDaysPosted":0,"lateFeesCents":0}
```

`POST /borrowings/:id/return` records the return, charges the late days not posted yet and frees the copy for the waitlist.

```
POST /api/v1/borrowings/6b2838ea8c62a0dbb8d1bdc6/return
{}

200 OK
{"id":"6b2838ea8c62a0dbb8d1bdc6","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"RETURNED","source":"ONLINE","heldAt":"2026-12-20T20:22:02.486Z","holdExpiresAt":"2026-12-22T20:22:02.486Z","pickedUpAt":"2026-12-20T20:22:17.866Z","dueDate":"2027-01-10","closedAt":"2026-12-20T20:22:18.419Z","lateDaysPosted":0,"lateFeesCents":0}
```

`GET /borrowings` returns the history of everyone, filtered by `email`, `isbn` and `status`.

```
GET /api/v1/borrowings?email=anna.peeters@example.be&status=RETURNED

200 OK
{"items":[{"id":"6b2838ea8c62a0dbb8d1bdc6","referenceId":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","status":"RETURNED","source":"ONLINE","heldAt":"2026-12-20T20:22:02.486Z","holdExpiresAt":"2026-12-22T20:22:02.486Z","pickedUpAt":"2026-12-20T20:22:17.866Z","dueDate":"2027-01-10","closedAt":"2026-12-20T20:22:18.419Z","lateDaysPosted":0,"lateFeesCents":0,"memberEmail":"anna.peeters@example.be","lateDays":0}],"nextCursor":null}
```

#### Wallet

`POST /me/wallet/top-ups` creates a payment between €1.00 and €500.00 in the status `PENDING`.

```
POST /api/v1/me/wallet/top-ups
{"amountCents":1000}

201 Created
{"paymentId":"pay_82737d64f8dc5511986366ec","amountCents":1000,"status":"PENDING"}
```

`POST /mock-provider/pay/:paymentId` plays the payment provider of the exercise, and it calls the callback twice to show that the second call changes nothing.

```
POST /api/v1/mock-provider/pay/pay_82737d64f8dc5511986366ec
{}

200 OK
{"outcomes":["CREDITED","REPEATED"]}
```

`POST /payments/callback` is the endpoint of the provider. The next example is signed with the default secret of the stack, `local-payment-webhook-secret`, which is a placeholder for local development only, so a real deploy should set its own `PAYMENT_WEBHOOK_SECRET`, as described in [chapter 10 of the technical design](docs/technical-design.md#10-security). The same body can be sent again, which answers `REPEATED` and does not credit again, but the request should be signed again with a new `X-Timestamp`, since a timestamp more than 300 seconds away from the clock of the api is answered with 401 `UNAUTHENTICATED`.

```
POST /api/v1/payments/callback
Content-Type: application/json
X-Timestamp: 1797798149
X-Signature: 915d2ec9ea737d40e6211eff309fd1b4e1242ec859be798d614dad2010c526ed

{"paymentId":"pay_e3fa495a9860c8022de2ac43","amountCents":500}

200 OK
{"outcome":"CREDITED"}
```

`GET /me/wallet` returns the balance and the lines of the ledger, with the late fees of a loan grouped in one line.

```
GET /api/v1/me/wallet

200 OK
{"balanceCents":1000,"lines":[{"kind":"TRANSACTION","id":"6b2838d68c62a0dbb8d1bdc4","type":"TOP_UP","amountCents":1000,"cause":{"kind":"PAYMENT","id":"pay_82737d64f8dc5511986366ec"},"title":null,"createdAt":"2026-12-20T20:21:42.264Z"}],"nextCursor":null}
```

#### Time travel

The two routes exist only when the stack runs with `FEATURE_TIME_TRAVEL=true`, a flag for local demos that should never be set in production, as described in [chapter 7.2 of the technical design](docs/technical-design.md#72-time-travel). They are used in the next chapter.

```
GET /api/v1/dev/clock

200 OK
{"offsetMs":0,"businessTime":"2026-12-20T20:22:59.450Z"}
```

`POST /dev/clock` moves the business clock forward by `advanceDays` (1 to 365) or by `advanceHours` (1 to 8760).

```
POST /api/v1/dev/clock
{"advanceDays":2}

200 OK
{"offsetMs":172800000,"businessTime":"2026-12-22T20:23:00.084Z"}
```

## Demo with time travel

The time-driven rules (hold expiry, due dates, late fees, reminders and purchase) read the business clock, which can be moved forward when the stack runs with `FEATURE_TIME_TRAVEL=true`, as described in [chapter 7.2 of the technical design](docs/technical-design.md#72-time-travel). The flag is false by default and serves only local demos, so it should never be set in production. The routes are for the librarian only, and the offset can only grow and is stored in the settings document, so it survives a restart. To start a demo from the real time, run `docker compose down -v` first. The api and the worker log the warning `Time travel is enabled: business time can be moved forward by librarians` at their start.

In PowerShell the stack starts with the following commands:

```
$ $env:FEATURE_TIME_TRAVEL="true"
$ docker compose up -d --build --wait
```

In a POSIX shell the first line is `export FEATURE_TIME_TRAVEL=true`. The demo drives the clock with curl as the librarian, and the curl commands need Git Bash, WSL or another POSIX shell, since in PowerShell 5.1 curl is an alias of Invoke-WebRequest and also curl.exe loses the double quotes of the JSON between single quotes, so the api answers 400 `MALFORMED_JSON`. The first command logs in and keeps the cookie, and the second one is the first jump, which the steps below explain:

```
$ curl -s -c .tmp/librarian.cookies -H "Content-Type: application/json" -H "Origin: http://localhost:8080" -d '{"email":"librarian@library.local","password":"change-me"}' http://localhost:8080/api/v1/auth/login
$ curl -s -b .tmp/librarian.cookies -H "Content-Type: application/json" -H "Origin: http://localhost:8080" -d '{"advanceDays":2}' http://localhost:8080/api/v1/dev/clock
```

The folder `.tmp` must exist, and the same jump can be sent again with another number of days. The jobs run on the real time, so after each jump the platform needs a short wait, which is 30 seconds for the hold expiry and 5 minutes for the late fees, the purchase and the reminders (in a measured run the four waits were about 13 seconds, 3, 5 and 5 minutes). The steps are the following:

1. Open http://localhost:8080, sign up as a member, top up €10.00 from the Wallet page and place a hold on a book. The email hold ready is in Mailpit (http://localhost:8025) and the balance is €7.00.
2. Jump `{"advanceDays":2}` and wait up to 30 seconds. The hold is expired in My loans, the email hold expired is in Mailpit, and the balance stays €7.00, because the fee of an expired hold is not refunded.
3. Place a new hold on the same book (the balance goes to €4.00) and confirm the pickup as the librarian, from the Desk page in a private window of the browser (the platform keeps one session cookie `sid` per browser) or with the following command, where `$BORROWING_ID` is the `id` of the hold returned by `GET /api/v1/me/borrowings` of the member. The due date is 21 days after the pickup.

   ```
   $ curl -s -b .tmp/librarian.cookies -X POST -H "Content-Type: application/json" -H "Origin: http://localhost:8080" -d '{}' http://localhost:8080/api/v1/borrowings/$BORROWING_ID/pickup
   ```
4. Jump `{"advanceDays":19}` and wait up to 5 minutes. The email due soon is in Mailpit.
5. Jump `{"advanceDays":9}`, which is 7 days after the due date, and wait up to 5 minutes. The email overdue is in Mailpit, My loans shows €1.40 of late fees (7 days at €0.20) and the balance is €2.60.
6. Jump `{"advanceDays":93}`, which is 100 days after the due date, and wait up to 5 minutes. The late fees reach the retail price of €20.00, the loan is PURCHASED in the history and the wallet shows the balance of -€16.00, which the member has to top up.

The same checks can be made from the api with the cookie jar of the member, where `GET /api/v1/me/borrowings` shows the status of the hold and of the loan, `GET /api/v1/me/wallet` the lines and `GET /api/v1/auth/me` the balance. The business time is returned by `GET /api/v1/dev/clock`. A jump is visible in the screens after the next refresh of the page, and My loans refetches every minute while it is open.

## Emails

The platform sends plain-text emails for the hold ready, the hold expired, the due soon, the overdue, the waitlist cancelled and the password reset, as described in [chapter 9 of the technical design](docs/technical-design.md#9-email-delivery). In the Docker Compose stack the SMTP server is Mailpit, which keeps every message and shows it in the browser at http://localhost:8025, and nothing leaves the machine. The subjects are Your hold is ready, Your hold has expired, Due soon, Overdue, Waitlist cancelled and Reset your password, each one followed by the title of the book when the email is about a book.

The worker sends the emails, and it can run in more than one copy to show that the delivery survives it. Example:

```
$ docker compose up -d --scale worker=2
```

The outbox row is claimed with a lease before the send and the retry of a failed send waits for growing delays, up to 8 attempts over about a day, so two workers never send the same email at the same time. Exactly once is not possible over SMTP, because a worker that crashes after the server accepted the message and before the row is marked SENT leaves no way to know if the message went out. The platform chooses at least once with a stable Message-ID in every message, and the residual duplicate is in the case of a crash in that window, as explained in the technical design.

## Left out

The delivery plan of [chapter 15 of the technical design](docs/technical-design.md#15-delivery-plan) names five items that are dropped first if the time runs out. Three of them were delivered: the waitlist-cancelled email (sent when a librarian deletes a reference with a waitlist), the rate limiting of the auth routes and of the account deletion (429 `RATE_LIMITED` with `Retry-After`) and the history filters of the librarian by member email, ISBN and status. The other two are not delivered. The first one is the `mongodb-atlas-local` search profile of Docker Compose, which would show the production search adapter (MongoDB Search with mongot) locally, and the catalogue search runs on the prefix keys of the technical design, which the brief needs at 100M references, while the second adapter is described in [chapter 6.4](docs/technical-design.md#64-limits-and-the-production-path) as the production path.

The second one is the end-to-end browser tests. The front-end has component tests with Testing Library and the api has the HTTP, integration and BDD tests, so the flows are covered below the browser, while a test that drives a real browser against the stack is not in the repository.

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
| 41 | Time travel | A development-only switch moves the business clock, so a reviewer can see hold expiry, reminders, late fees and purchase, as the chapter [Demo with time travel](#demo-with-time-travel) shows. It is disabled by default and sessions, reset links and expiring records keep the real time. | Waiting 48 hours or 100 days is not possible during a review. | [Technical design 7](docs/technical-design.md#7-time) |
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
| AI-assisted development | Agent instructions, skills and sub-agents stay local and are not committed. [docs/ai-usage.md](docs/ai-usage.md) describes them and how they were used. | The brief allows AI tools and asks how they were used. | None. |

## With more time

The wallet would get the following:

- CSV export of the wallet transactions for members and librarians
- A scheduled reconciliation job that alerts when a cached balance differs from the ledger
- Real refund of a positive balance on account deletion, through the payment provider
