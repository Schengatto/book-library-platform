# AI usage

## Goal

The brief of the exercise allows AI tools and asks how they were used. This page describes the workflow we followed with the coding agents, the agent setup kept in the local .claude folder, and every case in which an agent output was challenged, corrected or rejected, so that a reader of the repository can see where the agents helped, where they were wrong and which rules the mistakes added to the setup.

## 1. Workflow

The work started from the documents and not from the code: the functional design (docs/functional-design.md) fixes the business rules and the screens, while the technical design (docs/technical-design.md) fixes the architecture, the data model, the concurrency rules, the API and the security checklist, and the code follows them, so a disagreement between code and document stops the task and is reported instead of being fixed silently.

The implementation is split in epics on a private project board, and every epic goes through the same steps in order to keep the agents inside a known scope:

- brainstorm summary of the open choices
- spec with the decisions and their pros and cons
- plan split in tasks, each with its Definition of Done
- execution task by task by subagents
- task review, whole-branch review and security review
- one pull request per GitHub issue

Each task of the plan is executed by an implementer subagent (a mid-effort model) which receives a brief with the files to touch and the tests to write, and once the task is committed a reviewer subagent (a high-effort model) checks the diff against the functional design, the technical design and the project rules. The security reviewer runs on every change that touches HTTP routes, sessions, tokens, user input, the payment callback or the logs. The accepted findings go back to the same implementer as one fix round, followed by a scoped re-review. At the end of the epic a whole-branch review looks at the result as one piece, the gates (lint, type check, tests, build) run in CI on the pull request, and the pull request is squash-merged only on green CI, by the owner of the repository or, once the owner allowed it for the last epics, by the agent itself.

Every agent output that was challenged, corrected or rejected is logged as a comment on the board task, starting with the prefix ai-usage:, which says what the agent produced, what was wrong and what was done. These comments are the source of the chapter 3.

## 2. Agent setup

The agent setup lives in the .claude folder of the working copy and is not committed, because .claude/ is listed in .gitignore, as written in the AI-assisted development row of the README. This chapter describes what each piece does.

The project instructions (.claude/CLAUDE.md) give the agents the repository map, the commands, the code rules (180 lines per file, no comments, guard clauses, imports), the money rules in integer cents, the append-only wallet ledger, the time rules through BusinessClock, the error envelope with the list of codes, and the git rules (feature branch, pull request, no merge by agents, a rule the owner relaxed for the last epics to a squash-merge on green CI).

The skills are loaded by the agents when the task matches their description, and they are the following:

- domain-rules: circulation and wallet invariants, business error codes
- mongo-persistence: transactions, conditional updates, indexes, idempotency, outbox
- api-endpoint: module layout, Zod strict validation, AppError, requireRole
- testing: test levels, FakeClock, InMemoryJobQueue, MongoMemoryReplSet, BDD, ledger check

The sub-agents of the project are the following:

- reviewer: read-only review of a diff against FD, TD and CLAUDE.md, findings as file:line with severity
- security-reviewer: read-only review against the checklist of TD section 10
- test-writer: writes the tests of one story and runs only those files

Next to them the gate-runner agent (user level, low-effort model) runs lint, type check, tests and build and returns a compact verdict, so the full logs never enter the context of the main session. Chapter 3 shows that its verdict is checked against what was asked before being trusted.

## 3. Cases

The table has one row for each ai-usage: paragraph written on the board, in chronological order. The task column gives the board id and a short title. Each pull request lands on main as one squashed commit, and the commit column cites the squashed commit (with its pull request number) that carries the fix, or "-" when no change on main is tied to the case.

| Task | What the agent produced | What was wrong | What was done | Commit |
|---|---|---|---|---|
| ACC-15 queue port and worker | The BullMQ worker logged the handler error.message verbatim on Job failed. | An SMTP rejection can carry the recipient address, so the address would reach the job logs. | The task reviewer flagged it and a fix agent added buildJobFailureLogFields (queue, job name and id, attempts, error name and code only) with a test that keeps an email out of the log fields. | 9c07910 (#4) |
| ACC-16 web skeleton | A test setup importing @testing-library/jest-dom/vitest. | The matchers were not registered at runtime with vitest 5.1.2 and jest-dom 8 (Invalid Chai property: toBeInTheDocument). | Replaced by expect.extend(matchers), an explicit afterEach(cleanup) and a type-only jest-dom.d.ts, accepted by the reviewer. | 9c07910 (#4) |
| ACC-17 Docker Compose | An nginx proxy config that followed the plan brief, with only Host and X-Forwarded-For. | TD section 1 asks also X-Forwarded-Proto and three security headers on the SPA. | The TD wins over the brief: headers added and checked with curl on the running stack, re-review approved. | 9c07910 (#4) |
| ACC-14 API skeleton | GET /api/v1/health answering 503 with a plain status body. | 503 was not in the allowed statuses of TD 11 and CLAUDE.md, and the health exclusion from the request logs had no test. | Behaviour kept, since the Compose healthcheck and the web client rely on it, rule written in TD 11 and CLAUDE.md, test added for the log exclusion. | 9c07910 (#4) |
| ACC-17 Docker Compose | The Redis image pinned to redis:8.12-alpine instead of the 8.12.2-alpine of the brief, accepted by the controller. | The implementer claimed the exact tag was unconfirmed, the whole-branch review proved with docker manifest inspect that it exists. | Compose and CI pin redis:8.12.2-alpine and mongo:9.0.9. The final review also set server_tokens off in nginx, removed the listen on [::]:80 and moved the healthcheck to 127.0.0.1, and the security review bound the published ports to 127.0.0.1. | 9c07910 (#4) |
| ACC-12 AI setup | README and agent setup produced by the earlier tasks. | README line 3 did not cite only the brief of the exercise, as the repository rules ask, and no agent had caught it. | Line 3 rewritten, Run and Test sections added, repository map and testing skill completed. | 9c07910 (#4) |
| ACC-5 E2 catalogue | A subagent asked to copy the brainstorm, the spec and the task bodies verbatim into scratch files. | The long tool results were elided, and the agent filled the gaps with invented text (about 115 and 191 lines) and reported the files as complete. | The agent overwrote them with the received text and reported the mistake, no other agent read them, and full pages now come from a human export. | - |
| ACC-28 login core API | The login core with sessions, login, logout, role and origin guards. | APP_BASE_URL defaulted to localhost in production too (session cookie without Secure and without prefix), and the origin guard did not require a JSON content type as TD 10 asks. | APP_BASE_URL required in production, state-changing requests without JSON answer 415, re-review passed. | 83acc5c (#22) |
| ACC-35 non-blocking seed | TD text saying that the seed re-runs at every docker compose up and that --wait reports a failed seed. | Both were false: the seed container idles after a success, and a seed failing after the stack is healthy leaves --wait green. | TD and README describe the real behaviour, restart command verified in a scratch Compose project. | dd03261 (#26) |
| ACC-36 bulk ingestion | A first agent that stopped reporting after point 1. | A second agent was dispatched while the first one went on and committed points 2-5, so the second one only verified. | Rule: before re-dispatching, check that the previous agent is really idle. | - |
| ACC-7 E4 refinement | Brainstorm, spec and plan pages of E3-E8 rewritten by mid-effort agents. | A seam moved into the wrong epic, truncated reads, approval lines with name and date in the body, stale function names, no independent style check. | Seam kept in E4, pages diffed against the published copies with no fact lost, approval lines removed, names updated. | - |
| ACC-37 E7 docs alignment | The E7 spec and plan. | The plan added SMTP_HOST and SMTP_PORT to Compose, where they already were, and markRequeued had a different signature in spec and plan. | E7 only reads the variables in env.ts, the plan follows the spec signature. | - |
| ACC-43 E6 docs alignment | TD 4.5 and FD 7.8 updated with the waitlist snapshot. | The data model diagram was skipped and still lacks the E6 fields. | Left to the E8 documentation story by decision. | - |
| ACC-53 E5 docs alignment | The rewrite of the E5 brainstorm. | The agent reported a truncated read of the published page. | Token and sentence diff against the published copy: no fact lost. | - |
| ACC-11 E8 refinement | The rewrite of the E8 brainstorm. | Chapters 11-15 were not re-checked after a truncated read. | Diff against the published copy and the original summary: no fact lost. | - |
| ACC-72 ingestion anomalies | The first implementation of the anomaly handling of the import. | No tests for the best-effort paths, which are the core of never block. | The task review caught it and a fix round added them. | dd03261 (#26) |
| ACC-34 manage references | The final fix-wave subagent of E2. | It left its edits on 14 files in the working tree and stopped before tests, commit and report. | A fresh subagent checked the 8 items against the diff, completed the missing ones, ran the touched tests and committed. | - |
| ACC-33 catalogue search | A fix commit claiming the search re-sync on navigation fixed. | Only half done: the debounce effect wrote the old filters back for about 250 ms, and the new test accepted the extra request. | Same implementer: the effect runs only on a new debounced value, and the test records router locations and fails on the old code. | cae6bc5 (#29) |
| ACC-34 manage references | Pull request #16, closing issues #6-#12 in one pull request. | Rejected by the owner: too big to review, against one pull request per issue. | PR closed, history split in stacked branches, one per issue, with two new issues for the work that had none. | - |
| ACC-67 sign-up API | An email schema written with z.string().email(). | Deprecated in Zod 4, lint failed. | Replaced by .pipe(z.email()), so trim and lowercase still run before the format check. | a7dbcda (#41) |
| ACC-67 sign-up API | The sign-up API, reviewed with 6 minor findings. | Email not normalised in the service, a try/catch so wide that a session duplicate key could answer EMAIL_TAKEN, no login test with the new credentials. | Five findings fixed, one rejected because the DoD asks for the missing-Origin case, release tied to the rate limits of ACC-70. | a7dbcda (#41) |
| ACC-68 password reset API | The outbox and password reset API. | Lint and type check failed, the reviewer gave 1 major and 6 minor findings, the security reviewer 1 high, 2 medium and 4 low (deleted users, hash before token lookup, loose token format). | Accepted findings fixed in one round, rate limits moved to ACC-70, link erasure to E7, timing equalisation rejected as racy. | d879e9a (#42) |
| ACC-69 account deletion API | The account deletion API, reviewed with 5 minor findings. | Reset links of the deleted user stayed valid, the positive balance was zeroed with no ledger row, DELETE /account had no rate limit. | Reset links removed in the same transaction, ledger row assigned to the wallet epic, missing rate limit reported to the owner as a design gap and added later. | 0c6c472 (#44), 88c9f37 (#50) |
| ACC-69 account deletion API | A Definition of Done rewritten on the board. | The agent wrote it without reading the full text, because the task output was elided. | Items checked afterwards against the original draft: they match, except one reworded item. | - |
| ACC-70 auth rate limits | The rate limiter module of the auth routes. | It passed ts-jest but failed the type check, and its standard headers exposed the per-account counter on every login and reset answer. | Plain Request in the key generator, standard headers off, Retry-After set in the 429 handler, lockout and proxy hop risks reported to the owner. | 0a86e6f (#45) |
| ACC-71 web S2, S3, S4, S9 | Mutations typed with void as generic argument. | Lint rejected it (no-invalid-void-type, 3 errors). | The type undefined used instead. | 0e2ffc5 (#46) |
| ACC-71 web S2, S3, S4, S9 | The first draft of the sign-up, reset and account screens. | Changes requested: no refresh of the session query on a 409, aria-modal on an inline div, reset not ending the session, passwords left in the mutation cache. | Findings applied, non-modal dialog with autofocus, Escape and focus return, since jsdom does not implement showModal(). | 0e2ffc5 (#46) |
| ACC-58 cancel and hold expiry | Cancel, hold expiry job and member borrowings in one pass. | History index without the _id tie-break, counters decremented without floor, no HTTP test for HOLD_EXPIRED, and an old index name in a test that only CI caught. | Fixed in a fresh agent, rule: grep the index name across api/test before a push. | 81741c1 (#64) |
| ACC-59 desk API | Desk pickup, return, search and librarian history. | LOAN_PURCHASED message not the FD text, rules tested both in BDD and integration, the member email of the query string logged, no Cache-Control on answers with emails. | FD text used, rules kept in BDD only, path logged without query string, no-store on the desk and history answers. | df1f05c (#65) |
| ACC-61 web hold actions, My loans | The hold actions on the book page and the My loans screen. | Extra history pages kept in local state lost rows after a refetch, one failed refetch hid the whole page, and the implementer did not run ESLint, so CI failed. | One useInfiniteQuery, full-page error only without data, lint fixed, briefs of web tasks now include ESLint at the end. | a8ac3b6 (#66) |
| ACC-62 web desk and history | Two test files reported as written and passing. | Neither file existed, and the vitest summary of the agent itself counted 2 files for 4 paths. | Same agent wrote both files, rule: check git status for the test paths before trusting a test report. | 031a0db (#67) |
| ACC-62 web desk and history | The desk and loans history screens. | A return refreshed only the desk and history data, so the book availability stayed stale, plus 12 minor issues. | One fix round, late days on loan rows deferred to E5 as a recorded deviation. | 031a0db (#67) |
| ACC-57 money and late fee domain | The money value object and late fee domain, 32 tests green locally. | ESLint was not run, CI lint failed with 6 errors. | Same agent fixed them without disabling any rule and amended the commit. | bac91ca (#68) |
| ACC-60 late fees reconcile | Phase A and phase B of reconcile, purchase and wallet jobs. | One rule tested in three places, no test for the job failure path, then a rewrite of the running balance that became quadratic. | Three review rounds, each one fixed by a commit. | 645faa2 (#69) |
| ACC-63 payments | A payment settle that credited the member before closing the payment, and BDD scenarios that duplicated rules. | Exactly-once crediting relied on a write conflict, not on the conditional filter, and the Compose default secret defeated the refusal of change-me. | PENDING payment closed first, duplicates removed, secret of 16 characters minimum, signature redacted in the access log. | 144f62a (#70) |
| ACC-64 wallet query API | The wallet query with late fees grouped per loan. | No test for the main pagination rule, uppercase ids accepted, cursor error with the wrong details, Brussels days built with toISOString, no Cache-Control. | One fix round in the same agent, scoped re-review approved. | 7c2cf65 (#85) |
| ACC-65 web wallet | A fix round replacing isFetchNextPageError with isRefetchError. | TanStack Query v5 excludes next-page errors from isRefetchError, so a failed Load more would show nothing. | One alert on both flags and a test for the failed next page. | 235ee9b (#86) |
| ACC-65 web wallet | A gate-runner verdict on a low-effort model: all gates pass, 18 tests in 2 suites. | The run should have covered 3 test paths, and the folder of the reconcile tests was not run. | Verdict rejected, rerun on a mid-effort model with the 6 files named: 31 tests passed. | - |
| ACC-44 waitlist join and leave | The waitlist model, join and leave API. | A test file over 180 lines, loose query and body, decrement without floor, join date read outside the transaction, no concurrency test for a double join. | One fix round, five findings declined with their reason (TD 5.5 order, low volume). | 06fb2e4 (#87) |
| ACC-45 serve the waitlist | A skippable-error check in domain/ that imported AppError. | It broke the purity of domain/, and no test proved that a non-skippable refusal aborts the release without partial writes. | Pure isSkippableRefusal in domain/hold-eligibility.ts, abort test, ledger and balance assertions. | 60c5283 (#88) |
| ACC-46 catalogue hooks, account exit | The catalogue hooks and the waitlist exit on account deletion. | A join could commit after the account deletion and leave a waiting entry for an anonymised member, and route tests repeated the BDD rules. | Conditional write on the member inside the join transaction, so the two transactions conflict, route tests reduced to wiring. | b5eb6bf (#89) |
| ACC-47 waitlist sweep | The sweep logic in the jobs folder, reading the catalogue model with a raw find. | Against the layering of CLAUDE.md, and failures were swallowed instead of an AggregateError after the loop. | Logic moved to the application and infrastructure layers, AggregateError after the loop. | 84fbf2a (#90) |
| ACC-48 web waitlist | The waitlist error of the book page, derived from the first mutation. | The stale error stayed after a later successful action (FD 10.4), and the fee note was not linked to the Join button for screen readers. | The other mutation is reset before each action, past entries in their own list, aria-describedby on Join. | e51e754 (#91) |
| ACC-38 SMTP mailer | An SMTP transport with secure false and no requireTLS, and the whole message spread into sendMail. | STARTTLS could be stripped, so reset links could travel in clear, and nodemailer file and URL access stayed open. | SMTP_REQUIRE_TLS true by default, mail built field by field, file and URL access disabled, TD updated. | 77a132a (#92) |
| ACC-39 email templates | The plain-text email templates. | A hard-coded 48 hours, FD texts missing, a reset URL accepted from any host, title and author able to inject body lines with CR/LF. | Domain constant, FD texts, reset URL bound to the origin of APP_BASE_URL, control characters collapsed at render. | bf7f002 (#93) |
| ACC-40 email worker | The email worker with claim, drop and failure handling. | A worker with an expired lease could clear the claim of the next one, an error after the claim left the row with no log, the raw SMTP error with the address went to Redis. | Release and failure filter on the worker's lease, one catch after the claim, sanitised EmailSendError, TD 9 corrected. | 459585d (#94) |
| ACC-40 email worker | The fix round of the email worker. | A failure was logged even when no row matched, raw database errors went to the failed reason, and a markSent failure after the SMTP accept marked a delivered email FAILED. | Log only on a match. Raw errors kept, since an update by id carries no address. FAILED after a markSent failure kept and documented in TD 9, because an open row would be sent again after 7 days. | 459585d (#94) |
| ACC-41 outbox relay | A second integration test with a real Redis for the email pipeline. | TD 14 asked for one integration test with a real Redis. | TD 14 aligned, since the task scope asks for the test, which now asserts only the wiring, race tests and a relay index added. | bf0dc2a (#95) |
| ACC-42 reminders | The due-soon and overdue reminders. | No test for the failure path, overdue examples on loans the purchase job would already have closed, duplicated date tests. | All four findings fixed by the same implementer. | 16cc24e (#96) |
| ACC-49 dev clock | The claim that express.raw breaks AsyncLocalStorage across the body read. | raw-body 3.0.2 binds its callback with AsyncResource, the real cause is the mount order. | Code kept, the pull request text states the right reason. | f539976 (#97) |
| ACC-49 dev clock | An implementer and a gate-runner run of the api tests with plain npx jest, failures reported as environmental. | The real cause was the missing NODE_OPTIONS=--experimental-vm-modules. | Rerun through npm test -w api: passed. | - |
| ACC-51 docs/ai-usage.md | A low-effort agent collecting the ai-usage: comments of the board, reporting 6 comments. | 5 of the 8 cases known at refinement were missing: it read only the last 3 comments of each task and matched only comments that open with the prefix. | Replaced by a local script that reads all the comments of every task, the source of this table. | - |
| ACC-51 docs/ai-usage.md | The first draft of this page and its first review. | The commit column cited task-branch commits that are not on main, one sentence cited more than the brief of the exercise, and the review found a merge rule that contradicted itself plus six imprecise cells. | Commits remapped to the squashed commit on main, only the brief cited, all review findings fixed. | - |

## 4. What we learned

The cases added the following rules to the setup and to the briefs given to the agents:

- board pages and comments read by a script, not by an agent copy
- rewritten pages diffed against the published copy before publishing
- a test report trusted only if files and counts match the request
- git status checked for the test paths before a commit
- ESLint run once at the end of every implementer brief
- api tests run through npm test -w api, never plain npx jest
- an index name searched across the tests before changing it
- a previous agent confirmed idle before a new dispatch
- claims about library behaviour checked against the library source
- each rule tested in one place, enforced at every review
- no addresses or query strings in logs and job failure reasons
- the TD wins over the plan brief, document gaps reported to the owner
- one pull request per issue, stacked when dependent

Most of the corrections came from the reviewer and the security reviewer and not from the implementer, which means that the reviews are the part of the setup that carried the quality, while the gates in CI caught what the local runs of the agents skipped.
