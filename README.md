# Book Library Platform

Accountable interview case: an online platform where members of the Royal Library of Belgium search the catalogue, hold and borrow books and manage a wallet, and librarians manage the catalogue and the front desk.

- Brief: [resources/interview-case-book-library-platform.pdf](resources/interview-case-book-library-platform.pdf)
- Functional design: [docs/functional-design.md](docs/functional-design.md)

How to run, how to test, the API reference, the design decisions and the use of AI tools are added as the implementation lands.

## Assumptions

The brief leaves several rules open. The table lists each choice made to close them, why, and where the functional design applies it.

| # | Topic | Decision | Why | Where |
|---|---|---|---|---|
| 1 | Roles | A librarian account cannot hold or borrow books. | Keeps staff and member accounts separate; staff who want to borrow sign up as members. | [2](docs/functional-design.md#2-actors) |
| 2 | Email | Unique case-insensitively, stored lowercase. | `Anna@x.be` and `anna@x.be` are the same mailbox. | [5.1](docs/functional-design.md#51-sign-up-member) |
| 3 | Password | At least 10 characters, no other complexity rule. | Length matters more than character classes (NIST SP 800-63B). | [5.1](docs/functional-design.md#51-sign-up-member) |
| 4 | Sign-up | No email verification. | Not asked by the brief; listed as out of scope. | [5.1](docs/functional-design.md#51-sign-up-member) |
| 5 | Session | Expires after 7 days without activity. | Survives reloads and restarts, as asked, without living forever. | [5.2](docs/functional-design.md#52-login-session-and-logout) |
| 6 | Password reset | Link valid 1 hour, single use; a new request invalidates older links; a reset ends all sessions. | Limits the damage of a leaked link or a stolen session. | [5.3](docs/functional-design.md#53-password-reset) |
| 7 | Librarians | One librarian is seeded, credentials in this README; no screen to create more. | The brief only asks for one seeded librarian. | [5.4](docs/functional-design.md#54-librarians) |
| 8 | Account deletion | Refused with an active hold or loan, or a negative balance. | The library must get its books and its money back first. | [5.5](docs/functional-design.md#55-account-deletion-member) |
| 9 | Account deletion | Personal data erased, history kept anonymised. | Stock and money history must stay consistent. | [5.5](docs/functional-design.md#55-account-deletion-member) |
| 10 | Account deletion | A positive balance is forfeited and recorded as a transaction. | There is no real payment provider to refund to; a production system would refund it. | [5.5](docs/functional-design.md#55-account-deletion-member) |
| 11 | Reference | The ISBN identifies a reference and cannot be edited. | It is the natural key of an edition and the seed deduplicates on it. | [6.1](docs/functional-design.md#61-reference) |
| 12 | Retail price | The CSV has no price: every reference gets €20.00 by default, editable by librarians. | The late-fee purchase rule needs a price. | [6.1](docs/functional-design.md#61-reference) |
| 13 | Copies | Cannot be lowered below the copies held or on loan. Copies are counted, not tracked one by one. | The brief only gives a copy count per reference. | [6.2](docs/functional-design.md#62-librarian-management), [7.1](docs/functional-design.md#71-availability) |
| 14 | Reference deletion | Refused with active holds or loans; its waitlist is cancelled with an email. | A book out on loan must stay traceable. | [6.2](docs/functional-design.md#62-librarian-management) |
| 15 | Search | Word prefix match on title and author, case- and accent-insensitive, at least 2 characters per word, all words must match. | Fits search-as-you-type and can be served by an index at 100M references. | [6.3](docs/functional-design.md#63-search) |
| 16 | Search | Ordered by title (by year for year-only searches), "load more" pages, no total count. | Counting millions of matches is slow and not useful. | [6.3](docs/functional-design.md#63-search) |
| 17 | Seed data | Year `0` means unknown; HTML entities are decoded; same title and author with different ISBNs stay separate editions. | Found in `books_sample.csv`: 185 rows with year `0`, 521 with `&amp;`, 378 repeated title and author pairs. | [6.4](docs/functional-design.md#64-seed) |
| 18 | Seed | An existing reference is never overwritten. | Librarian edits survive a restart. | [6.4](docs/functional-design.md#64-seed) |
| 19 | Hold ready email | Sent when the hold is created. | An online hold reserves a copy at once, so it is ready immediately. | [7.2](docs/functional-design.md#72-placing-a-hold-member-online) |
| 20 | Hold expiry | The expiry time decides: a hold past 48 hours cannot be collected even if the expiry job has not run yet. | The result must not depend on job timing. | [7.4](docs/functional-design.md#74-hold-expiry-scheduler) |
| 21 | Waitlist | A member cannot wait for a book they already hold, borrow or wait for. Waitlist entries do not count toward the limit of 3. | Waiting reserves nothing. | [7.5](docs/functional-design.md#75-waitlist) |
| 22 | Waitlist | "Eligible" means passing the hold rules (fewer than 3 holds and loans, balance not negative and at least €3.00). Ineligible members are skipped but keep their place. | The automatic hold charges €3 and must respect the same limits as a manual one. | [7.5](docs/functional-design.md#75-waitlist) |
| 23 | Due date | The Brussels calendar day 21 days after pickup; on time until the end of that day. | Late fees are counted in Brussels calendar days. | [7.6](docs/functional-design.md#76-pickup-librarian-desk) |
| 24 | Top-up | Between €1.00 and €500.00. | Bounds for a mock provider. | [8.2](docs/functional-design.md#82-top-up) |
| 25 | Late fees | Charged day by day as separate transactions, and caught up at return. | The balance and "My loans" show fees as they build up, and each cent points to its loan and day. | [8.3](docs/functional-design.md#83-late-fees) |
| 26 | Purchase | The last late fee is capped so the total equals the retail price; the price is fixed on the loan when it starts. | Fees must stop exactly at the price, and a later price edit must not change a running loan. | [8.4](docs/functional-design.md#84-purchase-by-late-fees) |
| 27 | Emails | Up to 8 attempts with growing delays, then marked failed. | "Retry sends that fail" needs a limit. | [9.2](docs/functional-design.md#92-delivery-rules) |
