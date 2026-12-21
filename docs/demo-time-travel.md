# Demo with time travel

## Goal

This page shows how to see the time-driven rules of the platform (hold expiry, reminders, late fees and purchase) in a few minutes, by moving the business clock forward, and where the emails sent along the way can be read.

## Time travel

The time-driven rules (hold expiry, due dates, late fees, reminders and purchase) read the business clock, which can be moved forward when the stack runs with `FEATURE_TIME_TRAVEL=true`, as described in [chapter 7.2 of the technical design](technical-design.md#72-time-travel). The flag is false by default and serves only local demos, so it should never be set in production. The routes are for the librarian only, and the offset can only grow and is stored in the settings document, so it survives a restart. To start a demo from the real time, run `docker compose down -v` first. The api and the worker log the warning `Time travel is enabled: business time can be moved forward by librarians` at their start.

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

The platform sends plain-text emails for the hold ready, the hold expired, the due soon, the overdue, the waitlist cancelled and the password reset, as described in [chapter 9 of the technical design](technical-design.md#9-email-delivery). In the Docker Compose stack the SMTP server is Mailpit, which keeps every message and shows it in the browser at http://localhost:8025, and nothing leaves the machine. The subjects are Your hold is ready, Your hold has expired, Due soon, Overdue, Waitlist cancelled and Reset your password, each one followed by the title of the book when the email is about a book.

The worker sends the emails, and it can run in more than one copy to show that the delivery survives it. Example:

```
$ docker compose up -d --scale worker=2
```

The outbox row is claimed with a lease before the send and the retry of a failed send waits for growing delays, up to 8 attempts over about a day, so two workers never send the same email at the same time. Exactly once is not possible over SMTP, because a worker that crashes after the server accepted the message and before the row is marked SENT leaves no way to know if the message went out. The platform chooses at least once with a stable Message-ID in every message, and the residual duplicate is in the case of a crash in that window, as explained in the technical design.
