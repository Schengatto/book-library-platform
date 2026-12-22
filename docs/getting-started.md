# Getting started

## 1. Goal and what you get

This page walks a person from a clean machine to a working demo of the Book Library Platform: it explains how to prepare the machine, how to start the whole stack with Docker, how to log in and how to walk the main flows as a member and as a librarian. At the end of the chapter 6 you will have searched the catalogue, placed and cancelled holds, joined a waitlist, topped up a wallet, handled a pickup and a return at the desk and imported a small CSV, while the emails of the platform are read in Mailpit.

The stack started by Docker Compose is made of the following services:

- web: the React app served by nginx, which also proxies the api
- api: the Express api, with the OpenAPI document and the Swagger UI page
- worker: the BullMQ worker that runs the jobs, the catalogue import and the email delivery
- mongo: MongoDB with a single-node replica set
- redis: the queue storage of the jobs
- mailpit: the SMTP server that keeps every email and shows it in a browser
- prepare-db: a one-shot job that creates the indexes and the librarian account
- seed: a one-shot job that imports the catalogue of 10,000 rows (9,998 references after the cleaning)

## 2. Prerequisites

You need the following on the machine:

- Docker Desktop (or Docker Engine) with Docker Compose v2, checked with the command docker compose version
- git
- Node 26.15.0 (the file .nvmrc), only for the path without Docker described in the chapter 9
- curl, only for the optional checks (on Windows use Git Bash, since in PowerShell 5.1 curl is an alias of Invoke-WebRequest)

The stack publishes the following ports, all bound to 127.0.0.1, so they should be free before the start:

| Port | Service | Used for |
|---|---|---|
| 8080 | web | The web app and the api at /api/v1 |
| 8025 | mailpit | The Mailpit UI, where the emails are read |

The api (3000), mongo (27017), redis (6379) and the Mailpit SMTP (1025) stay inside the Compose network. Running the api and the web outside Docker uses the ports 3000 and 5173 (chapter 9).

## 3. Get the code and configure

Clone the repository and enter in the folder. All the commands of this page run from the repository root.

```
$ git clone https://github.com/Schengatto/accountable-challange.git
$ cd accountable-challange
```

No .env file is needed for the demo, because every variable has a working default in docker-compose.yml. Docker Compose reads a file .env from the repository root by itself (the file is ignored by git), so it is possible to start from the example and change only what is needed:

```
$ cp .env.example .env
```

Make sure that the .env used with Docker keeps the hosts mongo, redis and mailpit as in the example, since they resolve only inside the Compose network. The variables are the following:

| Variable | Default | Leave it or change it |
|---|---|---|
| MONGO_URL | mongodb://mongo:27017/library?replicaSet=rs0 | Leave it. The host mongo resolves only inside Compose |
| REDIS_URL | redis://redis:6379 | Leave it |
| LIBRARIAN_EMAIL | librarian@library.local | Change it only for another librarian address |
| LIBRARIAN_PASSWORD | change-me | Change it if other people can reach the machine |
| PAYMENT_WEBHOOK_SECRET | local-payment-webhook-secret | Leave it. It needs at least 16 characters and the value change-me is refused in production mode |
| APP_BASE_URL | http://localhost:8080 | Change it only when the browser reaches the web on another origin |
| SMTP_HOST, SMTP_PORT | mailpit, 1025 | Leave them |
| SMTP_REQUIRE_TLS | false | Leave it. Mailpit does not speak TLS |
| TRUST_PROXY_HOPS | 1 | Leave it. It counts nginx as one proxy |
| FEATURE_TIME_TRAVEL | true | Leave it for the time travel demo (chapter 7). Set false to keep the real time |
| FEATURE_API_DOCS | true | Set false to hide the Swagger UI page |

The two feature flags do the following. FEATURE_TIME_TRAVEL adds the routes under /api/v1/dev for the librarian, which move the business clock forward, and it runs the time-driven jobs every 10 seconds, so hold expiry, due dates, late fees and reminders can be seen in minutes. It is true in docker-compose.yml for the local demo and false in .env.example and in the api configuration, and it should never be true in a shared environment. FEATURE_API_DOCS serves the OpenAPI document at /api/v1/openapi.json and the Swagger UI page at /api/docs/, and without the flag in the environment the api keeps them off.

The librarian account is inserted only when its email does not exist yet, so a new password has no effect on a database already started once. In this case the data should be reset as described in the chapter 8. The APP_BASE_URL value should be equal to the origin that the browser sends, because the api answers 403 FORBIDDEN to every write that comes from another origin.

## 4. Start the stack

Start the whole stack with the following command (the first run builds the images and downloads the base ones, so it takes a few minutes):

```
$ docker compose up -d --build --wait
```

Once the command returns, check the state of the services:

```
$ docker compose ps -a
$ curl http://localhost:8080/api/v1/health
```

The services api, web, worker, mongo, redis and mailpit should be running and healthy, seed stays up idle after its import, prepare-db should be exited with code 0 (the option -a shows the exited services too), and the health check should answer the following body:

```
{"status":"ok"}
```

The addresses of the platform are the following:

| URL | What it is |
|---|---|
| http://localhost:8080 | The web app |
| http://localhost:8080/api/v1 | The api, through nginx and on the same origin of the web app |
| http://localhost:8080/api/docs/ | The Swagger UI page, only with FEATURE_API_DOCS=true (the default in Compose) |
| http://localhost:8080/api/v1/openapi.json | The OpenAPI document |
| http://localhost:8025 | Mailpit, where every email of the platform is read |

The api is usable as soon as prepare-db has finished, while the seed imports the catalogue in parallel, so in the first seconds after the start the catalogue can still be empty.

## 5. Log in

The platform has one seeded account, the librarian, since there is no screen to create it. The members sign up from the web app.

| Role | Email | Password | How |
|---|---|---|---|
| Librarian | librarian@library.local | change-me | Seeded by prepare-db (or the values of LIBRARIAN_EMAIL and LIBRARIAN_PASSWORD) |
| Member | any email | at least 10 characters | Sign up at http://localhost:8080/signup, which logs in at once and starts with a balance of €0.00 |

The login page is http://localhost:8080/login. The platform keeps one session cookie per browser, so the librarian and the member can be used at the same time only with two browsers, or with a normal window and a private one. An optional check of the librarian login from the shell is the following command:

```
$ curl -s -H "Content-Type: application/json" -H "Origin: http://localhost:8080" -d '{"email":"librarian@library.local","password":"change-me"}' http://localhost:8080/api/v1/auth/login
```

The answer carries the role LIBRARIAN. The Origin header is needed because the api accepts a write only from the origin of APP_BASE_URL.

## 6. Guided demo

The demo uses two windows: a normal one for the member and a private one for the librarian. Every step has an action (Do), the result (See) and the rule that it shows (Rule). The chapters of the rules are in the [functional design](functional-design.md).

### Member

1. Sign up
   - Do: open http://localhost:8080/signup, type an email (example: reader@example.com) and a password of at least 10 characters
   - See: you are logged in and the menu shows Catalogue, My loans, Wallet and Account, with a balance of €0.00
   - Rule: sign-up without email verification, password of at least 10 characters (5.1)

2. Search and prefix search
   - Do: in the Catalogue page type harr in the Title field, then add pot, then try rowling in the Author field and a range in the year fields
   - See: before any search the page shows the Latest publications. The results update while you type, they are ordered by title and show the author, the year and whether a copy is free, and Load more adds the next 20. A single letter does not start a search
   - Rule: title and author match by word prefix, ignoring case and accents, all the typed words must match and at least one filter is required (6.3)

3. Hold without balance
   - Do: open a Harry Potter book from the results
   - See: the Hold button is disabled with the message Not enough balance, top up first
   - Rule: a hold needs a balance of at least €3.00 (7.2)

4. Wallet and top-up
   - Do: open Wallet, keep or change the amount in Top up (EUR) (between 1.00 and 500.00) and click Pay
   - See: the balance becomes €10.00 and the list shows a Top-up line. The web starts the payment and the mock provider confirms it with a signed callback, so no real payment exists
   - Rule: the wallet is credited once per payment id, and a confirmation without a valid signature is rejected (8.2)

5. Place a hold and its fee
   - Do: back on the book page click Hold (€3.00)
   - See: the balance goes to €7.00, My loans shows the active hold with its expiry 48 hours later, and Mailpit has the email Your hold is ready: followed by the title
   - Rule: €3.00 charged with a hold fee transaction, expiry after 48 hours, hold ready email (7.2, 9.1). A member has at most 3 holds and loans together (7.2)

6. Cancel a hold
   - Do: place a hold on a second book, then in My loans click Cancel hold on that book
   - See: the hold disappears from the active ones and the wallet shows a refund of €3.00 (a Hold fee refund line)
   - Rule: a cancel before the pickup and before the expiry refunds the fee with a new transaction of opposite sign, and the ledger is never edited (7.3, 8.1)

The first hold stays active for the librarian part.

### Librarian

1. Log in
   - Do: in the private window open http://localhost:8080/login with librarian@library.local and change-me
   - See: the menu shows Catalogue, Manage references, Desk, History and Imports
   - Rule: the librarian logs in from the same page of the members and sees the desk screens (5.4, 10.1)

2. Pickup
   - Do: open Desk, type the member email in Member email (or an ISBN) and search, then click Confirm pickup on the hold of the first book
   - See: the hold becomes a loan with the due date 21 days later, visible in My loans of the member after a refresh
   - Rule: the pickup starts a loan due on the Brussels calendar day 21 days after the pickup day (7.6)

3. Return
   - Do: in Desk search the same member and click Record return on the loan
   - See: the loan closes with no late fee, because it is on time, and the copy is free again in the catalogue
   - Rule: at the return the platform charges the late days not charged yet and then frees the copy (7.7). Late fees are shown in the chapter 7

4. Waitlist
   - Do: as the librarian open Manage references, search a book (example: Clara Callan), click Edit, set Copies to 0 and click Save. As the member open the same book and click Join waitlist. As the librarian set Copies to 1 again and wait up to about a minute
   - See: with no free copy the member sees Join waitlist instead of Hold. Once the copies are raised, the waitlist job gives the first member a hold automatically, so the balance goes down by €3.00 and Mailpit has a new Your hold is ready email
   - Rule: a waitlist costs nothing at the join and does not count toward the 3 commitments, and when a copy becomes free the first eligible member in order of joining gets a hold with the same effects of 7.2 (7.5)

5. CSV import
   - Do: save the following file as demo-import.csv, open Imports, choose the file in CSV file and click Import
   - See: a run appears in the list as soon as the worker starts it and then turns to COMPLETED. Open it: the counters are Read 6 and Inserted 3, and the anomalies are listed by kind with their line of the file
   - Rule: the import never stops on a bad row, every anomaly is recorded with its kind and line, and an existing ISBN is left as it is (6.4, 10.11)

   ```
   ,id,title,author,publication_year,publisher
   0,9780000000017,Demo Book One,Jane Roe,2020,Demo Press
   1,9780000000024,Demo Book Two,John Doe,2019,Demo Press
   2,B00009ANY9,Not An Isbn,John Doe,2018,Demo Press
   3,9780000000031,,John Doe,2017,Demo Press
   4,9780000000017,Demo Book One Again,Jane Roe,2020,Demo Press
   5,9780000000048,Demo Book Four,Jane Roe,19x4,Demo Press
   ```

   The header is the one of the seed file: the first column is unnamed (a row number that the importer ignores) and the others are id (the ISBN), title, author, publication_year and publisher. The file should be a CSV of at most 5 MB, and only one import runs at a time. The anomalies of this file are the following:

   | Line | Kind | Why |
   |---|---|---|
   | 4 | INVALID_ISBN | B00009ANY9 is not an ISBN (it is an ASIN), so the row is skipped |
   | 5 | EMPTY_TITLE | The title is empty, so the row is skipped |
   | 6 | DUPLICATE_IN_FILE | The ISBN of the line 2 comes a second time, so the row is skipped |
   | 7 | INVALID_YEAR | 19x4 is not a number, so the reference is inserted with an unknown year |

   The three references inserted have 4 copies and a retail price of €20.00, and they can be found in the Catalogue searching demo book. The anomalies are also listed on the page of the run in Imports, in one table for each kind.

## 7. Time travel part

The rules that depend on the time (hold expiry after 48 hours, the emails due soon and overdue, late fees of €0.20 for each day, and the purchase of the book at €20.00) cannot be seen in a normal demo, so the platform can move its business clock forward, which the local stack allows by default with FEATURE_TIME_TRAVEL=true. The page [Demo with time travel](demo-time-travel.md) explains how to move the clock as the librarian from the Swagger UI page in the browser, and it lists the emails. The shortest path through that page is the following:

- reset the data with the chapter 8 of this page, then start the stack with docker compose up
- hold expiry: steps 1 and 2 (top up, hold, jump 2 days) show the hold expired in My loans, the email Your hold has expired in Mailpit and no refund
- reminder emails: steps 3 to 5 (new hold, pickup at the desk, jump 19 days, then 9 days) show the emails Due soon and Overdue in Mailpit
- late fees: the step 5 shows €1.40 of late fees (7 days at €0.20) in My loans and in the wallet

With the flag on the jobs run every 10 seconds, so after each jump the result is visible within about 10 seconds and a refresh of the page.

## 8. Stop, reset data and rebuild

The following commands stop the stack and keep the data, which lives in the volumes mongo-data and redis-data:

```
$ docker compose down
```

To remove the data too (accounts, wallets, imports, queue) and start again from the seed, remove the volumes:

```
$ docker compose down -v
$ docker compose up -d --build --wait
```

After a change of the code or of the .env, the same up command rebuilds the images and recreates only the services that changed. A full rebuild without the cache is the following:

```
$ docker compose build --no-cache
$ docker compose up -d --wait
```

Running the seed again creates no duplicates, because a reference is identified by its ISBN, so a restart without the option -v keeps the edits of the librarian.

## 9. Run api and web outside Docker

This path is for who changes the code. It needs Node 26.15.0 (run nvm use in the repository root and check with node -v), and the database, the queue and the SMTP server still come from Docker. Compose does not publish their ports, so a small override file should do it. Create the folder .tmp if it does not exist (it is ignored by git) and save the following content as .tmp/dev-ports.yml:

```
services:
  mongo:
    ports:
      - "127.0.0.1:27017:27017"
  redis:
    ports:
      - "127.0.0.1:6379:6379"
  mailpit:
    ports:
      - "127.0.0.1:1025:1025"
```

Stop any full stack before, since the ports 27017, 6379 and 8025 should be free, then start only the three services:

```
$ docker compose -f docker-compose.yml -f .tmp/dev-ports.yml up -d --wait mongo redis mailpit
```

The api does not read a .env file, so the variables should be set in every terminal that runs an api command or the worker. In a POSIX shell:

```
$ export MONGO_URL="mongodb://localhost:27017/library?replicaSet=rs0&directConnection=true"
$ export REDIS_URL=redis://localhost:6379
$ export LIBRARIAN_EMAIL=librarian@library.local
$ export LIBRARIAN_PASSWORD=change-me
$ export PAYMENT_WEBHOOK_SECRET=local-payment-webhook-secret
$ export APP_BASE_URL=http://localhost:5173
$ export SMTP_HOST=localhost
$ export SMTP_PORT=1025
$ export SMTP_REQUIRE_TLS=false
$ export FEATURE_API_DOCS=true
```

In PowerShell each line becomes $env:NAME="value". The values need the following explanation:

- MONGO_URL: the replica set announces its member as mongo:27017, a name that does not resolve on the host, so directConnection=true is needed to connect straight to localhost
- REDIS_URL: required by the api and by the worker
- LIBRARIAN_EMAIL and LIBRARIAN_PASSWORD: read only by prepare-db
- PAYMENT_WEBHOOK_SECRET: at least 16 characters
- APP_BASE_URL: the dev server of the web sends the origin http://localhost:5173, and with the default http://localhost:8080 login and writes answer 403
- SMTP_HOST, SMTP_PORT and SMTP_REQUIRE_TLS: read by the worker, which sends the emails to Mailpit
- FEATURE_API_DOCS: optional, it defaults to false outside Docker

Then run the commands in this order, the last three each in its own terminal with the same variables:

```
$ npm ci
$ npm run prepare-db -w api
$ npm run seed -w api
$ npm run dev -w api
$ npm exec -w api -- cross-env NODE_OPTIONS=--conditions=development tsx src/worker.ts
$ npm run dev -w web
```

Once the three processes run, the web app is at http://localhost:5173 (the dev server proxies /api to http://localhost:3000), the health check is at http://localhost:5173/api/v1/health and Mailpit is at http://localhost:8025. The accounts and the demo steps are the same of the chapters 5 and 6. The worker is needed for the CSV import, the emails and the jobs, so without it the import stays queued. To stop, press Ctrl+C in each terminal and run docker compose down (add -v to remove the data).

## 10. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| docker compose up fails with a port already allocated or in use (8080 or 8025) | Another program or another stack uses the port | Stop it, or change the left side of the port in docker-compose.yml and set APP_BASE_URL to the new web origin |
| Login or any write answers 403 FORBIDDEN with Origin not allowed | The origin of the browser differs from APP_BASE_URL. Typical cases are the dev server on 5173 with the default value, or a web reached through another host or port | Set APP_BASE_URL to the exact origin of the browser and recreate the api (docker compose up -d) or restart it |
| Services stay in starting, or the api never gets healthy | The replica set of mongo is not ready yet. The health check of mongo initiates it and retries for about two minutes | Wait, look at docker compose logs mongo and docker compose ps. If it does not recover, reset with docker compose down -v |
| The api outside Docker cannot connect, with ENOTFOUND mongo or a timeout on the replica set | The Docker value of MONGO_URL was used on the host, or directConnection=true is missing | Use the MONGO_URL of the chapter 9 and check that the port 27017 is published |
| Temporal is not defined at start or in the tests | Node older than 26 | Run nvm use in the repository root and check that node -v prints v26.15.0 |
| No emails in Mailpit | The address 8080 was opened instead of 8025, or the worker is not running, or SMTP_HOST and SMTP_PORT point elsewhere | Open http://localhost:8025, check docker compose ps worker (outside Docker start the worker), wait a few seconds for the delivery |
| The catalogue is empty just after the start | The seed is still importing | Wait a few seconds and check docker compose logs seed |
| The api stops with Invalid configuration | A variable is missing or invalid (PAYMENT_WEBHOOK_SECRET has less than 16 characters or is change-me in production, REDIS_URL is missing) | Fix the variable named in the message |
| Docker works with the example and breaks after editing .env | A .env with localhost hosts (the ones of the chapter 9) was read by Compose | Keep the hosts mongo, redis and mailpit in the .env used with Docker |
| The new librarian password does not work | The account exists already and prepare-db does not update it | docker compose down -v, then start again |
| The import answers 413 or 415 | The file is bigger than 5 MB or is not a CSV | Use a CSV file of at most 5 MB |
