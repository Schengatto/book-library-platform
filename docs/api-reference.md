# API reference

## Goal

This page shows how to call the api of the platform, with the session and origin rules, the error envelope and one real request and response for every endpoint, so that a reader can try the api without reading the code.

## Contents

- [Overview](#overview)
- [Session and same-origin rules](#session-and-same-origin-rules)
- [Error envelope](#error-envelope)
- [Endpoints](#endpoints)
  - [Health and session](#health-and-session)
  - [Password reset and account](#password-reset-and-account)
  - [Catalogue](#catalogue)
  - [Holds, waitlist and loans](#holds-waitlist-and-loans)
  - [Desk and history](#desk-and-history)
  - [Imports](#imports)
  - [Wallet](#wallet)
  - [Time travel](#time-travel)

## Overview

The api answers under the base path `/api/v1`, with JSON requests and responses. In the Docker Compose stack the browser, and every example of this page except the payment callback, reaches it through nginx at `http://localhost:8080/api/v1`, so the web app and the api share one origin, while the callback of the example was sent directly to the api. The signatures of the endpoints and the rules behind them are in [chapter 11 of the technical design](technical-design.md#11-api), while this page shows how to call them.

## Session and same-origin rules

Signup and login answer with a session cookie, named `sid` over http and `__Host-sid` when `APP_BASE_URL` is https, which is `HttpOnly` and `SameSite=Lax`. The session expires after 7 days without activity and 30 days after the login in any case, and logout, a password reset and an account deletion end it. In order to keep the cookie, the examples use a cookie jar of curl with `-c` to write it and `-b` to send it.

Every request with a method other than GET, HEAD and OPTIONS should carry the header `Origin` equal to the origin of `APP_BASE_URL` (`http://localhost:8080` by default) and the header `Content-Type: application/json`, even when the body is empty. A wrong origin is answered with 403 `FORBIDDEN` and a wrong content type with 415 `UNSUPPORTED_MEDIA_TYPE`. The content type of `POST /imports` is `text/csv` instead. The only endpoint outside this rule is `POST /payments/callback`, which is called by the payment provider and not by a browser, so it has no cookie and no origin, and it is authenticated by an HMAC instead. It still needs the header `Content-Type: application/json`, because the api reads the raw body for the signature only with that type. The signature is the SHA-256 HMAC, in hexadecimal, of the text `{timestamp}.{raw body}` with the key `PAYMENT_WEBHOOK_SECRET`, sent in the headers `X-Timestamp` (unix seconds, accepted within 5 minutes) and `X-Signature`, and a wrong one is answered with 401 `UNAUTHENTICATED`.

The amounts are integer cents in the fields that end with `Cents`, the dates are ISO strings in UTC, except `dueDate`, which is a Brussels calendar day as `YYYY-MM-DD`. The lists that can be long (search, history, wallet) answer with `nextCursor`, which is `null` on the last page, and the next page is requested by sending it back in the query parameter `cursor`.

## Error envelope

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
| `IMPORT_IN_PROGRESS` | 409 | Upload of a catalogue file while another import runs, with `details.runId` |
| `EMAIL_TAKEN` | 409 | Signup with an email already used, `details.field` is `email` |
| `RESET_LINK_INVALID` | 409 | Reset confirm with a token unknown, expired or already used |
| `HAS_COMMITMENTS` | 409 | Account deletion with active holds or loans, with `details.commitments` |
| `NEGATIVE_BALANCE` | 409 | Account deletion with a negative balance, with `details.amountToTopUpCents` |
| `PAYLOAD_TOO_LARGE` | 413 | Body over the limit |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | `Content-Type` is not `application/json`, or not `text/csv` on `POST /imports` |
| `REFINE_SEARCH` | 422 | Search without a usable word and without a year range, or too slow |
| `RATE_LIMITED` | 429 | Too many requests on an auth route or on account deletion, with the header `Retry-After` |
| `INTERNAL_ERROR` | 500 | Unexpected error |

## Endpoints

The roles are public (no session), any (member or librarian), member and librarian. The table lists every endpoint, and the paragraphs after it show one request and its response for each one.

| Method | Path | Role | Purpose | Example |
|---|---|---|---|---|
| GET | `/health` | public | Healthcheck of Docker Compose, 200 when MongoDB answers a ping | [Health and session](#health-and-session) |
| POST | `/auth/signup` | public | Create a member and start the session | [Health and session](#health-and-session) |
| POST | `/auth/login` | public | Start the session | [Health and session](#health-and-session) |
| POST | `/auth/logout` | any | End the session | [Health and session](#health-and-session) |
| GET | `/auth/me` | any | Current user, balance and commitments | [Health and session](#health-and-session) |
| POST | `/auth/password-reset/request` | public | Send the reset email | [Password reset and account](#password-reset-and-account) |
| POST | `/auth/password-reset/confirm` | public | Set a new password | [Password reset and account](#password-reset-and-account) |
| DELETE | `/account` | member | Delete the own account, password in the body | [Password reset and account](#password-reset-and-account) |
| GET | `/references` | any | Search by `title`, `author`, `yearFrom`, `yearTo` and `cursor` | [Catalogue](#catalogue) |
| GET | `/references/:id` | any | Details, free copies and the status of the caller on it | [Catalogue](#catalogue) |
| POST | `/references` | librarian | Add a reference | [Catalogue](#catalogue) |
| PATCH | `/references/:id` | librarian | Edit a reference | [Catalogue](#catalogue) |
| DELETE | `/references/:id` | librarian | Delete a reference | [Catalogue](#catalogue) |
| POST | `/references/:id/holds` | member | Place a hold | [Holds, waitlist and loans](#holds-waitlist-and-loans) |
| POST | `/references/:id/waitlist` | member | Join the waitlist | [Holds, waitlist and loans](#holds-waitlist-and-loans) |
| DELETE | `/references/:id/waitlist` | member | Leave the waitlist | [Holds, waitlist and loans](#holds-waitlist-and-loans) |
| GET | `/me/borrowings` | member | Own holds, loans, waitlist and history | [Holds, waitlist and loans](#holds-waitlist-and-loans) |
| POST | `/borrowings/:id/cancel` | member | Cancel an own hold | [Holds, waitlist and loans](#holds-waitlist-and-loans) |
| GET | `/desk/borrowings` | librarian | Active holds and loans by `email` or `isbn` | [Desk and history](#desk-and-history) |
| POST | `/borrowings/:id/pickup` | librarian | Confirm the pickup | [Desk and history](#desk-and-history) |
| POST | `/borrowings/:id/return` | librarian | Record the return | [Desk and history](#desk-and-history) |
| GET | `/borrowings` | librarian | History of everyone, filters `email`, `isbn`, `status` and `cursor` | [Desk and history](#desk-and-history) |
| POST | `/imports` | librarian | Upload a catalogue CSV, answered with the id of the run | [Imports](#imports) |
| GET | `/imports` | librarian | Import runs, newest first, with `cursor` | [Imports](#imports) |
| GET | `/imports/:runId` | librarian | One import run with its counters | [Imports](#imports) |
| GET | `/imports/:runId/anomalies` | librarian | Anomalies of one run, `kind` required, with `cursor` | [Imports](#imports) |
| GET | `/me/wallet` | member | Balance and lines, late fees grouped per loan, `lateFeesOf=:borrowingId` for the daily rows | [Wallet](#wallet) |
| POST | `/me/wallet/top-ups` | member | Create a payment and return its `paymentId` | [Wallet](#wallet) |
| POST | `/payments/callback` | provider (HMAC) | Payment succeeded, idempotent on `paymentId` | [Wallet](#wallet) |
| POST | `/mock-provider/pay/:paymentId` | member | Simulates the provider, which calls the callback twice | [Wallet](#wallet) |
| GET | `/dev/clock` | librarian, dev only | Current offset and business time | [Time travel](#time-travel) |
| POST | `/dev/clock` | librarian, dev only | Advance the business clock by days or hours | [Time travel](#time-travel) |

The examples come from a real run of the stack with `FEATURE_TIME_TRAVEL=true`, so the values are real and the ids will differ on another database. Long arrays are cut with `...` and nothing else is changed. The headers of a response that do not matter here are left out.

### Health and session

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

### Password reset and account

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

### Catalogue

`GET /references` searches by word prefix on title and author, with an optional range of years, ordered by title.

```
GET /api/v1/references?title=harry%20potter&yearFrom=1998&yearTo=2005

200 OK
{"items":[{"id":"6b26a797b25666fce3e3f3be","isbn":"0439064864","title":"Harry Potter and the Chamber of Secrets (Book 2)","author":"J. K. Rowling","year":1999,"copies":4,"freeCopies":4},{"id":"6b26a796b25666fce3e3ea22","isbn":"0439064872","title":"Harry Potter and the Chamber of Secrets (Book 2)","author":"J. K. Rowling","year":2000,"copies":4,"freeCopies":4},...],"nextCursor":null}
```

`GET /references/latest-publications` returns the 20 most recent references, by year from the newest and then by title, without the ones that have an unknown year. It takes no parameter, so an unknown query parameter answers `VALIDATION_ERROR` (400), and it has no `nextCursor`.

```
GET /api/v1/references/latest-publications

200 OK
{"items":[{"id":"6b2838df8c62a0dbb8d1bdc5","isbn":"9780000000002","title":"The Pragmatic Reader","author":"Jane Doe","year":2020,"copies":1,"freeCopies":1},...]}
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

### Holds, waitlist and loans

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

### Desk and history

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

### Imports

`GET /imports`, `GET /imports/:runId` and `GET /imports/:runId/anomalies` read what the seed and the uploads wrote, so the librarian does not need the database shell. The answers are not cached. A run that crashed before closing stays `RUNNING`.

`POST /imports` uploads a catalogue CSV, with the same columns as the seed file, and the worker imports it. The body is the raw file, with the header `Content-Type: text/csv` and at most 5 MB, and the origin rule above applies. The answer is `202 Accepted` with the id of the run, which starts as `RUNNING` once the worker takes the job, so until then `GET /imports/:runId` answers `404 NOT_FOUND`. Only one import runs at a time: while another is running the answer is `409 IMPORT_IN_PROGRESS` with the id of the running one in `details.runId`, and a crashed import frees the lock after 30 minutes. An empty file is answered with `400 VALIDATION_ERROR`, a file over 5 MB with `413 PAYLOAD_TOO_LARGE`, and another content type with `415 UNSUPPORTED_MEDIA_TYPE`.

```
POST /api/v1/imports
Content-Type: text/csv

202 Accepted
{"runId":"6b2838c18c62a0dbb8d1bd01"}

409 Conflict
{"error":{"code":"IMPORT_IN_PROGRESS","message":"An import is already running","details":{"runId":"6b2838c18c62a0dbb8d1bd01"}}}
```

`GET /imports` returns the runs of the catalogue import, newest first, 20 per page.

```
GET /api/v1/imports

200 OK
{"items":[{"id":"6b2838c18c62a0dbb8d1bd01","source":"seed","status":"COMPLETED","startedAt":"2026-12-20T20:20:11.120Z","finishedAt":"2026-12-20T20:21:02.874Z","recordsRead":10000,"inserted":9998,"existing":0,"skipped":2,"anomaliesByKind":{"INVALID_ISBN":1,"DUPLICATE_IN_FILE":1}}],"nextCursor":null}
```

`GET /imports/:runId` returns one run, and `404 NOT_FOUND` when the run does not exist or the id is not an id.

`GET /imports/:runId/anomalies` returns the anomalies of one kind of the run, 50 per page in the order they were recorded. The query parameter `kind` is required, one of the kinds of [chapter 4.10 of the technical design](technical-design.md#410-importanomalies).

```
GET /api/v1/imports/6b2838c18c62a0dbb8d1bd01/anomalies?kind=INVALID_ISBN

200 OK
{"items":[{"id":"6b2838c28c62a0dbb8d1bd02","kind":"INVALID_ISBN","line":4521,"rowId":"4520","isbn":"B00009ANY9","detail":null}],"nextCursor":null}
```

### Wallet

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

`POST /payments/callback` is the endpoint of the provider. The next example is signed with the default secret of the stack, `local-payment-webhook-secret`, which is a placeholder for local development only, so a real deploy should set its own `PAYMENT_WEBHOOK_SECRET`, as described in [chapter 10 of the technical design](technical-design.md#10-security). The same body can be sent again, which answers `REPEATED` and does not credit again, but the request should be signed again with a new `X-Timestamp`, since a timestamp more than 300 seconds away from the clock of the api is answered with 401 `UNAUTHENTICATED`.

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

### Time travel

The two routes exist only when the stack runs with `FEATURE_TIME_TRAVEL=true`, a flag for local demos that docker-compose.yml turns on by default and that should never be set in production, as described in [chapter 7.2 of the technical design](technical-design.md#72-time-travel). They are used in the next chapter, and the page [Demo with time travel](demo-time-travel.md) calls them from the Swagger UI.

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

The same endpoints are described by the OpenAPI 3.1 document [openapi.json](openapi.json), generated from the routes. The local stack also serves it as a Swagger UI page at http://localhost:8080/api/docs/, described in the chapter [API reference](../README.md#api-reference) of the README.
