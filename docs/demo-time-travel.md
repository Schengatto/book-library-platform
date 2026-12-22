# Demo with time travel

## Goal

This page shows how to see the time-driven rules of the platform (hold expiry, reminders, late fees and purchase) in a few minutes from the browser only, by moving the business clock forward from the Swagger UI page, and where the emails sent along the way can be read.

## Time travel

The time-driven rules read the business clock, which the librarian can move forward when the stack runs with FEATURE_TIME_TRAVEL=true, as described in [chapter 7.2 of the technical design](technical-design.md#72-time-travel). The local docker-compose.yml sets the flag to true by default, so a plain docker compose up is enough, while the api configuration and .env.example keep it false, because the flag serves only local demos and should never be set in production. With the flag on the worker runs the hold expiry, the waitlist sweep, the reminders, the late fees and the purchase every 10 seconds, so a jump is picked up within about 10 seconds. The offset can only grow and is stored in the database, so it survives a restart, and in order to start again from the real time is needed to run the following command before the next docker compose up:

```
$ docker compose down -v
```

The platform keeps one session per browser, so the demo uses two windows: a normal window for the member and a private window for the librarian (librarian@library.local, password change-me). The clock is moved from the librarian window with the following steps:

1. Log in as the librarian at http://localhost:8080
2. Open http://localhost:8080/api/docs/ in the same window
3. Open POST /api/v1/dev/clock in the section dev and click on Try it out
4. Write the body {"advanceDays": 2} with the number of days of the step and click on Execute
5. Check the answer 200 with the new businessTime, and GET /api/v1/dev/clock shows it again at any time

The Swagger UI is served by nginx on the same origin of the web, so the browser sends the session cookie and the Origin header like it does for the web, and no token has to be copied. After each jump wait about 10 seconds and refresh the page of the member. The steps are the following:

1. In the member window open http://localhost:8080, sign up as a member, top up €10.00 from the Wallet page and place a hold on a book. The email hold ready is in Mailpit (http://localhost:8025) and the balance is €7.00.
2. Jump 2 days. The hold is expired in My loans, the email hold expired is in Mailpit, and the balance stays €7.00, because the fee of an expired hold is not refunded.
3. Place a new hold on the same book (the balance goes to €4.00), then in the librarian window confirm the pickup from the Desk page. The due date is 21 days after the pickup.
4. Jump 19 days. The email due soon is in Mailpit.
5. Jump 9 days, which is 7 days after the due date. The email overdue is in Mailpit, My loans shows €1.40 of late fees (7 days at €0.20) and the balance is €2.60.
6. Jump 93 days, which is 100 days after the due date. The late fees reach the retail price of €20.00, the loan is PURCHASED in the history and the wallet shows the balance of -€16.00, which the member has to top up.

My loans also refetches every minute while it is open, so a jump becomes visible there without a refresh too.

## Emails

The platform sends plain-text emails for the hold ready, the hold expired, the due soon, the overdue, the waitlist cancelled and the password reset, as described in [chapter 9 of the technical design](technical-design.md#9-email-delivery). In the Docker Compose stack the SMTP server is Mailpit, which keeps every message and shows it in the browser at http://localhost:8025, and nothing leaves the machine. The subjects are Your hold is ready, Your hold has expired, Due soon, Overdue, Waitlist cancelled and Reset your password, each one followed by the title of the book when the email is about a book.

The worker sends the emails, and it can run in more than one copy to show that the delivery survives it. Example:

```
$ docker compose up -d --scale worker=2
```

The outbox row is claimed with a lease before the send and the retry of a failed send waits for growing delays, up to 8 attempts over about a day, so two workers never send the same email at the same time. Exactly once is not possible over SMTP, because a worker that crashes after the server accepted the message and before the row is marked SENT leaves no way to know if the message went out. The platform chooses at least once with a stable Message-ID in every message, and the residual duplicate is in the case of a crash in that window, as explained in the technical design.

## Appendix: the same jump from a terminal

The clock can also be moved with curl from Git Bash, WSL or another POSIX shell (in PowerShell 5.1 curl is an alias of Invoke-WebRequest and the JSON loses its double quotes). The first command logs in as the librarian and keeps the cookie in the folder .tmp, which must exist, and the second one jumps 2 days:

```
$ curl -s -c .tmp/librarian.cookies -H "Content-Type: application/json" -H "Origin: http://localhost:8080" -d '{"email":"librarian@library.local","password":"change-me"}' http://localhost:8080/api/v1/auth/login
$ curl -s -b .tmp/librarian.cookies -H "Content-Type: application/json" -H "Origin: http://localhost:8080" -d '{"advanceDays":2}' http://localhost:8080/api/v1/dev/clock
```
