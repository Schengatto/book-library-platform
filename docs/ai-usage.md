# AI usage

## Goal

The brief of the exercise allows AI tools and asks how they were used. In this page is described the development process of the solution, in which AI was applied as an executive assistant, the tests that surround every change, and a few cases where an AI output was challenged, corrected or rejected during the review, so that a reader of the repository can see which part of the work was done by the AI and which part stayed with a person.

## 1. Process

The development of the solution included the support of AI, with the Claude models and a Qwen 4 model running locally, applied as an executive assistant: the AI executes tasks that are defined, scoped and reviewed by a person, while the analysis, the decisions and the merge stay with the owner of the repository. The process is the same one we always follow, with or without AI, and it goes through the following steps:

1. Brainstorm on the requirements
2. Functional analysis, with proposals on the assumptions
3. Technical analysis, with solutions validated on cost, benefit, pros and cons
4. Breakdown in epics and tasks
5. Execution of each single task by the AI
6. One pull request per task, personal review, progressive merge on main

The brainstorm started from the brief, in order to list the rules it leaves open and the questions to close before writing any code. The functional analysis ([functional-design.md](functional-design.md)) answers them with the business rules and the screens, and every open point closed there is proposed as an assumption, which is listed with its reason in the chapter [Assumptions](../README.md#assumptions) of the README. Once the functional analysis was stable the technical analysis ([technical-design.md](technical-design.md)) was built on it, and every choice in it (data model, concurrency, search at 100M references, jobs, emails, security) was compared with its alternatives on cost, benefit and pros and cons before being fixed.

The technical analysis is then broken down in epics and every epic in tasks, which are kept small on purpose: a small task fits in a small context and can be described with very detailed instructions (the files to touch, the rules of the two documents that apply, the tests to write and the Definition of Done), and this is what gives the best quality of the AI output, while a large task with a vague brief is where the AI starts to guess. From that point the code follows the documents and not the opposite, so if the AI finds a disagreement between code and document it should stop the task and report it, instead of changing a rule silently.

Every task ends in its own pull request on a feature branch, linked to a GitHub issue, and the owner of the repository reviews it personally before the merge, so the changes reach main progressively, one reviewed task at a time and never as a big batch. During the review every AI output that was challenged, corrected or rejected is noted on the task, and the chapter 4 shows the most meaningful cases.

## 2. Rules the AI worked by

Every task was executed under the same rules, which come from the two design documents and are the rules of the project, so a person writing the same code should follow them in the same way. The rules applied to every task are the following:

- The code follows the functional and the technical design, and a disagreement between code and document stops the task and is reported, never fixed silently
- Money is integer cents everywhere (fields ending in Cents, the value object Money of api/src/shared/domain), formatted in euros only at the edge, in the web and in the emails
- The wallet ledger is append-only: a correction is a new transaction of opposite sign (example: HOLD_FEE_REFUND), every charge carries a unique idempotency key, and the cached balance of the member is updated in the same transaction and rebuilt from the ledger if the two differ
- Business time is read only through the business clock, and the Brussels calendar days are computed only in api/src/shared/brussels-time.ts
- Every error has the same envelope with a fixed list of codes, and every request body and query is validated by a strict Zod schema
- The domain folders are pure, the routes only parse, call and answer, and the business logic stays in the service or in the application layer
- Files with logic stay under 180 lines, with English names, guard clauses, shallow nesting and no code comments, except one line above a constant whose intent no name can carry
- Every rule is tested in one place only, and every task goes in one pull request with Conventional Commits, never pushed straight to main

Part of these rules is checked automatically on every pull request, so a violation fails the CI before the review. The ESLint configuration (eslint.config.ts) fails on new Date(), Date.now() and Temporal.Now outside api/src/shared/clock, on a Mongoose import inside a domain folder and on a TypeScript file over 180 lines, and the guards of test/lint-guards.test.mjs prove that these three checks keep working. The append-only ledger is enforced by construction, since the ledger repository exposes only insert and read, and after every BDD scenario and concurrency test a ledger check compares the cached balance with the sum of the transactions, so a drift fails the test that caused it. The other rules (design first, money at the edge, Brussels days, error codes, layering, names, comments, nesting and the pull request flow) are checked in the personal review of every pull request.

## 3. Tests

The whole process is surrounded by tests, in order to be sure that a new version of the software never breaks what was already working. Every task brings the tests of its own code, and the CI workflow ([ci.yml](../.github/workflows/ci.yml)) runs on every pull request that is ready for review the following:

- lint, code-reading guards and type check
- Jest unit, integration and HTTP tests of the api
- Vitest and Testing Library tests of the web
- Cucumber BDD scenarios of api/features against the application layer
- build of api and web, and npm audit

The api tests run on a real MongoDB replica set in memory, so the transactions behave like in production, and the concurrency tests start parallel operations on the same copy, hold or waitlist and check that only one of them wins (example: 20 members asking for the only copy give one hold and 19 NO_COPY_AVAILABLE). The money logics of the late fees are tested with property-based tests written with fast-check, and the business time is moved by hand through a fake clock, so the tests of holds, due dates and reminders never depend on the real time.

The end-to-end check is the job compose-smoke, which runs once the other checks are green: it builds and starts the whole stack with Docker Compose (MongoDB replica set, Redis, Mailpit, api, worker and web), checks the health endpoint of the api through the web proxy, that the worker is running and that the web page is served, then stops the stack, starts it again keeping the volumes and repeats the same checks, so a change that breaks the start of the platform or its restart turns the pull request red. There are no browser end-to-end tests: the screens are covered by the front-end tests and the rules behind them by the BDD scenarios.

## 4. Cases from the review

The table shows five cases in which the AI output looked complete but was not accepted as it was. The commit column cites the squashed commit on main with its pull request number.

| Area | What the AI produced | What was wrong | What was done | Commit |
|---|---|---|---|---|
| Login | The login core with sessions, role and origin guards. | APP_BASE_URL defaulted to localhost also in production, so the session cookie lost Secure and its prefix, and the origin guard did not require a JSON content type. | APP_BASE_URL required in production, state-changing requests without JSON answer 415. | 83acc5c (#22) |
| Catalogue search | A fix declared complete for the search filters on navigation. | Only half done: the old filters came back for about 250 ms, and the new test accepted the extra request. | The effect runs only on a new debounced value, and the test fails on the old code. | cae6bc5 (#29) |
| Reference management | One pull request closing seven issues. | Too big to review, against the rule of one pull request per task. | Rejected, history split in stacked branches, one per issue. | - |
| Payments | A settle that credited the member before closing the payment. | Exactly-once crediting relied on a write conflict and not on the conditional filter, and the Compose default secret defeated the refusal of change-me. | PENDING payment closed first, secret of 16 characters minimum, signature redacted in the access log. | 144f62a (#70) |
| SMTP mailer | A transport with secure false and no requireTLS. | STARTTLS could be stripped, so the reset links could travel in clear. | SMTP_REQUIRE_TLS true by default, mail built field by field, file and URL access of the mailer disabled. | 77a132a (#92) |

## 5. What we learned

The cases confirm the choices of the process. The AI output often looks complete also when it is not (a fix done half, a test that accepts the bug, a report on files that were not read in full), so a task is closed only when the review has checked the diff against the two documents and the tests prove the rule, and not when the AI says it is done. Most of the corrections came from the review and the security review and not from the first execution, while the checks in CI caught what the local runs skipped, and this is the reason why every change goes through a pull request and is never pushed on main directly.
