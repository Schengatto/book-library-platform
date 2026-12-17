# Functional Design - Book Library Platform

Status: draft 1, 2026-12-17.
Source brief: [resources/interview-case-book-library-platform.pdf](../resources/interview-case-book-library-platform.pdf).
Seed data: [resources/books_sample.csv](../resources/books_sample.csv).

This document describes **what** the platform does, from the point of view of its users. How it is built (data model, APIs, jobs, infrastructure) is in the technical design.

The brief is incomplete on purpose. Every rule that is not stated in the brief is marked as an assumption (`A-nn`) and collected in [section 10](#10-assumptions).

---

## 1. Context and goals

The Royal Library of Belgium wants an online platform where:

- **members** find books in the catalogue, hold a copy online, collect it at the front desk and manage their wallet;
- **librarians** manage the catalogue and run the front desk (pickups and returns).

Scale: 100M references, 50k members, a small team of librarians.

Goals:

1. Correct business rules under concurrency: two members can never get the same last copy, a member can never exceed the limits, every euro is accounted for.
2. A catalogue search that stays fast at 100M references.
3. Time-driven behaviour (hold expiry, late fees, reminders) that happens exactly once, even with several API instances and crashes.
4. A web front-end that shows correct, up-to-date state.

Non-goals: visual polish, real payments, a real mail provider, mobile apps.

---

## 2. Actors

| Actor | Description |
|---|---|
| Visitor | Not logged in. Can sign up, log in and reset a password. |
| Member | Signed-up user. Searches, holds, borrows, pays. |
| Librarian | Staff user, created by the seed only. Manages references and the front desk. |
| Payment provider | External system that confirms wallet top-ups. Mocked. It can call the platform more than once for the same payment. |
| Scheduler | The platform itself acting on time: expires holds, charges late fees, sends reminders. |

A librarian is not a member: a librarian account cannot hold or borrow books (A-01).

---

## 3. Glossary

| Term | Meaning |
|---|---|
| Reference | A catalogue entry (one edition of a book): ISBN, title, author, publication year, publisher, retail price, number of copies. |
| Copy | A physical item of a reference. A reference has 4 copies by default. |
| Free copy | A copy that is neither reserved by an active hold nor out on an active loan. |
| Hold | A copy reserved online for one member for 48 hours, waiting for pickup at the desk. |
| Loan | A copy collected by a member, due back 21 days after pickup. |
| Waitlist | Ordered queue of members waiting for a copy of a reference that has no free copy. |
| Wallet | The member's balance in euro, changed only through transactions. |
| Transaction | A single, immutable change to a wallet balance, with its cause. |
| Commitment | An active hold or an active loan. A member has at most 3. |

---

## 4. Scope and priorities

The brief warns that everything may not fit. Priorities, highest first:

| Priority | Area | Why |
|---|---|---|
| Must | Holds, loans, waitlist with all limits, concurrency-safe | Core business, and where correctness is judged |
| Must | Wallet with idempotent top-up, hold fee, refunds, late fees, traceable transactions | Money must be exact |
| Must | Catalogue search at 100M scale and idempotent seed | Explicit hard requirement |
| Must | Accounts: sign-up, login, logout, server-side sessions, password reset, account deletion | Entry point for everything else |
| Must | Notifications sent once per event, with retry | Explicit hard requirement |
| Must | `docker compose up` runs everything and seeds data | Deliverable |
| Must | Front-end screens listed in section 9 | Deliverable |
| Should | Librarian history of all members, with filters | Listed in the brief, simple read-only view |
| Could | Email verification on sign-up, rate limiting, audit of librarian actions | Production hardening, not in the brief |
| Won't | Real payment provider, multiple libraries or branches, fines appeals, i18n, accessibility audit, pixel-level design | Outside the brief |

What is finally left out is listed in the README with the reason.

---

## 5. Accounts and authentication

### 5.1 Sign-up (Member)

- A visitor signs up with email and password.
- The email is unique, compared case-insensitively and stored lowercase (A-02).
- Password: at least 10 characters (A-03).
- After sign-up the member is logged in. There is no email verification (A-04).
- A new member starts with a wallet balance of €0.00.

### 5.2 Login, session and logout

- Login with email and password. A wrong email and a wrong password return the same error message, so the form does not reveal which accounts exist.
- The session survives a page reload and a browser restart until it expires (A-05: sliding expiry of 7 days of inactivity).
- Logout ends the session **on the server**: the session can no longer be used, even if someone kept a copy of it.

### 5.3 Password reset

1. On "Forgot password" the visitor enters an email. The answer is always the same ("if an account exists, we sent an email"), whether the email exists or not.
2. If the account exists, the platform sends an email with a reset link.
3. The link is valid for 1 hour and can be used once (A-06). Asking again invalidates the previous link.
4. Setting a new password ends **all** sessions of that account (A-07).

### 5.4 Librarians

- Librarians cannot sign up. The seed creates one librarian, whose credentials are in the README (A-08).
- Login, logout and session rules are the same as for members. Librarians can also reset their password.

### 5.5 Account deletion (Member)

- A member can delete their own account after typing their password again.
- Deletion is refused while the member has an active hold or loan, or a negative balance: the member must return the books and settle the debt first (A-09).
- On deletion: all sessions end, waitlist entries are removed, the email and password are erased, so the email can sign up again. Past holds, loans and transactions are kept, anonymised, because the library needs its stock and money history (A-10).
- A positive balance is forfeited and recorded as a closing transaction. A real system would refund it to the member (A-11).

---

## 6. Catalogue

### 6.1 Reference

| Field | Rules |
|---|---|
| ISBN | Required, unique, ISBN-10 or ISBN-13 (digits, last character may be `X`). Identifies the reference. Cannot be changed after creation (A-12). |
| Title | Required. |
| Author | Required. |
| Publication year | Optional. Between 1000 and the current year. A missing year means "unknown" (A-13). |
| Publisher | Optional. |
| Retail price | Required, in euro, greater than €0. Default €20.00 (A-14). |
| Number of copies | Integer, at least 0. Default 4. |

### 6.2 Librarian management

- A librarian adds, edits and deletes references.
- Lowering the number of copies is refused if it would go below the copies currently held or on loan (A-15).
- Raising the number of copies creates free copies: waiting members are served from the waitlist (see 7.5).
- Deleting a reference is refused while it has an active hold or loan. Its waitlist entries are cancelled and the waiting members are told by email (A-16).

### 6.3 Search

- Members and librarians search with three optional filters: **title**, **author**, **publication year range** (from, to, inclusive). At least one filter is required.
- Title and author match by word prefix, ignoring case and accents: `harr pot` matches "Harry Potter and the Goblet of Fire". All typed words must match (A-17).
- The year range excludes references with an unknown year.
- Results are ordered by title, then ISBN, and loaded 20 at a time with "load more". The total count is not shown, because counting millions of matches is slow and not useful (A-18).
- Each result shows title, author, year and whether a copy is free.
- The search must stay fast at 100M references: no full scan of the catalogue is allowed (technical design covers how).

### 6.4 Seed

- On start, the platform loads `books_sample.csv` (10,000 rows) and one librarian.
- Running the seed again creates no duplicates: a reference is identified by its ISBN. An existing reference is left as it is, so librarian edits survive a restart (A-19).
- Data cleaning, from an analysis of the file:
  - the first unnamed column is a row number and is ignored;
  - 521 rows contain HTML entities (`&amp;`): they are decoded;
  - 185 rows have year `0`: stored as unknown year;
  - 378 title and author pairs appear with different ISBNs: they are different editions and stay separate references;
  - every seeded reference gets 4 copies and the default retail price of €20.00 (the file has no price).

---

## 7. Copies, holds, loans and waitlist

### 7.1 Availability

`free copies = number of copies - active holds - active loans`

A copy is not a separate record a member chooses: the member holds "a copy" of a reference, and the librarian hands over any physical item at the desk (A-20).

### 7.2 Placing a hold (Member, online)

A member places a hold on a reference. All these rules are checked together, at the same moment:

| Rule | Error shown |
|---|---|
| The reference has at least one free copy | "No copy available, you can join the waitlist" |
| The member has fewer than 3 commitments (holds + loans) | "You already have 3 holds and loans" |
| The member has no active hold or loan of this reference | "You already have this book" |
| The balance is not negative | "Your balance is negative, top up first" |
| The balance is at least €3.00 | "Not enough balance, top up first" |

On success, in one step:

- the hold is created, active, expiring **48 hours later**;
- €3.00 is charged to the wallet (transaction "hold fee");
- if the member was on the waitlist of that reference, they leave it;
- a "hold ready" email is queued (A-21).

If two members race for the last copy, exactly one gets it; the other gets the "no copy available" answer.

### 7.3 Cancelling a hold (Member)

- A member can cancel an active hold before pickup.
- The €3.00 fee is refunded (transaction "hold fee refund").
- The copy becomes free and goes to the waitlist (7.5).

### 7.4 Hold expiry (Scheduler)

- 48 hours after creation, an active hold that was not collected expires.
- The fee is **not** refunded.
- The copy becomes free and goes to the waitlist (7.5).
- A "hold expired" email is queued.
- A pickup confirmed after the 48 hours is refused, even if the scheduler has not run yet: the expiry time decides, not the job (A-22).

### 7.5 Waitlist

- A member can join the waitlist of a reference only when it has no free copy, and only if they do not already hold, borrow or wait for that reference (A-23).
- Joining is free. Waitlist entries do not count toward the limit of 3 commitments (A-24).
- A member can leave the waitlist at any time.
- **When a copy becomes free** (return, hold cancellation, hold expiry, more copies added), the platform takes the **first eligible member** in order of joining and gives them a hold automatically, with the same effects as 7.2: 48 hours, €3.00 charged, "hold ready" email.
- A member is eligible if, at that moment, they pass the hold rules of 7.2 (fewer than 3 commitments, balance not negative and at least €3.00). A member who is not eligible is skipped but keeps their place, so they can be served at the next free copy once eligible again (A-25).
- If nobody on the list is eligible, the copy stays free and anyone can hold it.

### 7.6 Pickup (Librarian, desk)

- At the desk the librarian finds the member's active holds (by member email) and confirms the pickup.
- The hold becomes "collected" and a loan starts. The due date is the Brussels calendar day 21 days after the pickup day; the book is on time if returned before the end of that day (A-26).

### 7.7 Return (Librarian, desk)

- The librarian finds the active loan (by member email or ISBN) and records the return.
- Late fees not yet charged are charged up to the return day (8.3).
- The copy becomes free and goes to the waitlist (7.5).

### 7.8 History

- A member sees their own holds, loans and waitlist entries, active and past, with status and dates.
- A librarian sees the same for every member, filtered by member email, ISBN and status.

### 7.9 Lifecycles

```mermaid
stateDiagram-v2
    [*] --> Active: placed online or promoted from waitlist (fee charged)
    Active --> Collected: librarian confirms pickup within 48h (loan starts)
    Active --> Cancelled: member cancels (fee refunded)
    Active --> Expired: 48h pass (fee kept)
    Collected --> [*]
    Cancelled --> [*]
    Expired --> [*]
```

```mermaid
stateDiagram-v2
    [*] --> Active: pickup confirmed, due in 21 days
    Active --> Returned: librarian records the return
    Active --> Purchased: late fees reach the retail price
    Returned --> [*]
    Purchased --> [*]
```

```mermaid
stateDiagram-v2
    [*] --> Waiting: member joins (no free copy)
    Waiting --> Promoted: a copy frees up and member is first eligible (hold created)
    Waiting --> Left: member leaves, places a hold, or deletes the account
    Waiting --> Cancelled: reference deleted
    Promoted --> [*]
    Left --> [*]
    Cancelled --> [*]
```

---

## 8. Wallet

### 8.1 Balance and transactions

- Every member has one wallet in euro, with cent precision.
- The balance changes only through transactions. Each transaction stores its type, amount (positive or negative), resulting balance, time and the record that caused it (payment, hold, loan). The balance always equals the sum of the transactions.

| Transaction type | Amount | Cause |
|---|---|---|
| Top-up | + amount paid | Payment id |
| Hold fee | - €3.00 | Hold |
| Hold fee refund | + €3.00 | Hold |
| Late fee | - €0.20 per late day | Loan and the late day |
| Account closure | - remaining positive balance | Member |

### 8.2 Top-up

- The member chooses an amount between €1.00 and €500.00 (A-27) and pays through the mock payment provider.
- The provider confirms the payment by calling the platform with a payment id and the amount. It may call more than once for the same payment: the wallet is credited **once per payment id**. A repeated call with the same id and a different amount is rejected and logged.

### 8.3 Late fees

- €0.20 for each calendar day a loan is late, counted in Belgian time (Europe/Brussels, summer and winter time included).
- A day that has started counts in full: a book due on 10 March and returned on 11 March at 00:05 is 1 day late.
- A late day is charged at the start of that day (just after midnight, Brussels time), as its own transaction. So the balance and the "My loans" screen show the fees as they build up, and each euro cent points to its loan and day (A-28).
- At return, any late day not charged yet is charged first, so the result does not depend on when the scheduler last ran.
- Late fees can make the balance negative. A negative balance blocks new holds (also from the waitlist) but not returns.

Example: due date 10 March, retail price €20.00.

| Day | Late days | Charged that day | Total fees |
|---|---|---|---|
| 10 March | 0 | €0.00 | €0.00 |
| 11 March | 1 | €0.20 | €0.20 |
| 12 March | 2 | €0.20 | €0.40 |
| 18 June (day 100) | 100 | €0.20 | €20.00, loan purchased |

### 8.4 Purchase by late fees

- When the total late fees of a loan reach its retail price, the member is treated as having bought the book: the loan closes as "purchased", the copy leaves the stock (number of copies minus one) and no more fees are charged.
- The last charge is capped so the total never exceeds the retail price (A-29).
- The waitlist is not served, because no copy came back.
- The retail price used is the one of the reference when the loan started, so a later price edit does not change a running loan (A-30).

### 8.5 Holds and balance

- A hold can never make the balance negative: placing it needs at least €3.00 (7.2).
- A member with a negative balance cannot place holds and is skipped on waitlists.

---

## 9. Notifications

### 9.1 Emails

| Email | When | Recipient |
|---|---|---|
| Hold ready | A hold is created, online or from the waitlist | Member |
| Hold expired | A hold expires after 48 hours | Member |
| Due soon | The Brussels calendar day 2 days before the due date, if the loan is still active | Member |
| Overdue | The Brussels calendar day 7 days after the due date, if the loan is still active | Member |
| Password reset | On request | Account owner |
| Waitlist cancelled | The reference was deleted | Member |

### 9.2 Delivery rules

- Each email goes out **once per event**: the same hold never gets two "hold ready" emails, even with several API instances or a job that crashes halfway.
- A send that fails is retried with growing delays, up to 8 attempts over about a day, then marked failed and shown in the logs (A-31).
- If a member deletes the account before an email is sent, the email is dropped.
- In the local setup, all emails land in Mailpit.

---

## 10. Assumptions

| Id | Assumption |
|---|---|
| A-01 | Librarians and members are separate accounts; a librarian cannot hold or borrow. |
| A-02 | Emails are unique case-insensitively and stored lowercase. |
| A-03 | Password minimum 10 characters, no other complexity rule. |
| A-04 | No email verification on sign-up. |
| A-05 | Sessions expire after 7 days without activity. |
| A-06 | Reset links last 1 hour, single use; a new request invalidates older links. |
| A-07 | A password reset ends all sessions of the account. |
| A-08 | One librarian is seeded with credentials documented in the README; there is no screen to create more. |
| A-09 | Account deletion is refused with an active hold or loan, or a negative balance. |
| A-10 | Deleted accounts are anonymised, not erased, to keep stock and money history. |
| A-11 | A positive balance on deletion is forfeited (recorded as a transaction); a real system would refund it. |
| A-12 | The ISBN identifies a reference and cannot be edited. |
| A-13 | Year `0` or missing means unknown; unknown years never match a year range. |
| A-14 | The CSV has no retail price: references get €20.00 by default, editable by librarians. |
| A-15 | Copies cannot be lowered below the copies held or on loan. |
| A-16 | A reference with active holds or loans cannot be deleted; its waitlist is cancelled with an email. |
| A-17 | Title and author match by word prefix, case- and accent-insensitive; all words must match. |
| A-18 | Results are ordered by title, paginated with "load more", no total count. |
| A-19 | The seed never overwrites an existing reference. |
| A-20 | Copies are counted, not tracked individually. |
| A-21 | An online hold is ready at once, so "hold ready" is sent when the hold is created. |
| A-22 | Expiry time is authoritative: an overdue hold cannot be collected even if the expiry job has not run. |
| A-23 | A member cannot wait for a reference they already hold, borrow or wait for. |
| A-24 | Waitlist entries do not count toward the 3 commitments. |
| A-25 | Ineligible waiting members are skipped but keep their place. |
| A-26 | Due date is a Brussels calendar day: pickup day + 21 days; on time until the end of that day. |
| A-27 | Top-up between €1.00 and €500.00. |
| A-28 | Late fees are charged day by day as transactions, and caught up at return. |
| A-29 | The last late fee is capped so the total equals the retail price exactly. |
| A-30 | The retail price is fixed on the loan when it starts. |
| A-31 | Failed emails: up to 8 attempts with growing delays, then marked failed. |

---

## 11. Screens

The front-end is judged on state handling and correctness, not pixels. Wireframes below show content and actions only.

### 11.1 Map

| Screen | Who | Purpose |
|---|---|---|
| S1 Login | Visitor | Email and password |
| S2 Sign-up | Visitor | Email and password |
| S3 Forgot password | Visitor | Request the reset email |
| S4 Reset password | Visitor with link | Set a new password |
| S5 Catalogue search | Member, Librarian | Search as you type |
| S6 Book page | Member, Librarian | Details, availability, Hold or Join waitlist |
| S7 My loans | Member | Active holds, loans with late fees, waitlist, history |
| S8 Wallet | Member | Balance, transactions, top-up |
| S9 Account | Member | Log out, delete account |
| S10 Manage references | Librarian | Search, add, edit, delete |
| S11 Reference form | Librarian | Add or edit a reference |
| S12 Desk | Librarian | Confirm pickups, record returns |
| S13 Loans history | Librarian | Everyone's holds and loans |

Navigation bar: member sees Catalogue, My loans, Wallet (with balance), Account. Librarian sees Catalogue, Manage references, Desk, History. Both have Log out.

### 11.2 S1 Login, S2 Sign-up, S3 Forgot password, S4 Reset password

```
+--------------------------------------+
|  Royal Library                        |
|                                      |
|  Email     [______________________]  |
|  Password  [______________________]  |
|                                      |
|  [ Log in ]                          |
|  Forgot password?  |  Create account |
+--------------------------------------+
```

- S2 has the same fields plus a password rule hint, and logs the member in on success.
- S3 has one email field and always shows "If an account exists, we sent you an email".
- S4 opens from the email link, asks for the new password twice, and shows "link expired or already used" when it is.

### 11.3 S5 Catalogue search

```
+-------------------------------------------------------------+
| Catalogue                                                    |
| Title [harry pot______]  Author [rowl____]  Year [1990]-[2005]|
|                                                             |
| Harry Potter and the Chamber of Secrets                     |
|   J. K. Rowling - 1999                       2 of 4 free    |
| Harry Potter and the Goblet of Fire                         |
|   J. K. Rowling - 2000                       none free      |
| ...                                                         |
|                     [ Load more ]                           |
+-------------------------------------------------------------+
```

- Results update while typing, after a short pause. A slower, older answer never replaces a newer one.
- States: empty (no filter yet), loading, no results, error with retry.
- The filters are kept in the URL, so reload and back keep the search.

### 11.4 S6 Book page

```
+-------------------------------------------------------------+
| < Back to results                                            |
| Harry Potter and the Goblet of Fire                         |
| J. K. Rowling - 2000 - Scholastic - ISBN 0439139600         |
|                                                             |
| Availability: 0 of 4 copies free                            |
| You are 3rd on the waitlist                                 |
|                                                             |
| [ Hold (EUR 3.00) ]   or   [ Join waitlist ]  [ Leave ]     |
+-------------------------------------------------------------+
```

- Shows "Hold" when a copy is free, "Join waitlist" when none is free.
- When the member cannot act, the button is disabled with the reason: 3 commitments reached, balance negative or below €3.00, already has this book, already waiting.
- After an action the page shows the new state from the server (availability, wallet balance in the nav bar). If the server refuses (for example someone took the last copy a second earlier), the message explains why and the page refreshes.
- Librarians see the same page without member buttons, plus an "Edit" link.

### 11.5 S7 My loans

```
+-------------------------------------------------------------+
| My loans                                   2 of 3 used       |
|                                                             |
| HOLDS                                                       |
|  Clara Callan        ready at the desk until 19 Dec 14:05   |
|                                                [ Cancel ]   |
| LOANS                                                       |
|  Classical Mythology   due 21 Dec      on time              |
|  Decision in Normandy  due 02 Dec      15 days late  EUR 3.00|
|                                                             |
| WAITLIST                                                    |
|  The Kitchen God's Wife      position 2         [ Leave ]   |
|                                                             |
| HISTORY                                                     |
|  Jane Doe       loan   returned 10 Nov    late fees EUR 0.40|
|  Flu            hold   expired 02 Nov                       |
+-------------------------------------------------------------+
```

- Late fees shown are the ones charged so far, so they match the wallet.
- Cancelling a hold shows the €3.00 refund in the wallet right away.

### 11.6 S8 Wallet

```
+-------------------------------------------------------------+
| Wallet                                 Balance  EUR -1.20    |
| Your balance is negative: you cannot place holds.            |
|                                                             |
| Top up  [ 20.00 ] EUR   [ Pay ]                              |
|                                                             |
| 17 Dec 10:02  Late fee   Decision in Normandy, 16 Dec -0.20 |
| 16 Dec 00:00  Late fee   Decision in Normandy, 15 Dec -0.20 |
| 12 Dec 09:30  Hold fee   Clara Callan                 -3.00 |
| 01 Dec 18:00  Top-up     payment pay_8f3c...         +10.00 |
+-------------------------------------------------------------+
```

- "Pay" goes through the mock payment provider. The balance updates once the payment is confirmed; a repeated confirmation does not add money twice.
- Each transaction names its cause.

### 11.7 S9 Account

- Shows email and role, "Log out" and "Delete account".
- Delete asks for the password and explains when it is refused (active holds or loans, negative balance) and that a positive balance is lost.

### 11.8 S10 Manage references and S11 Reference form

```
+-------------------------------------------------------------+
| Manage references                         [ + Add reference ]|
| Title [______]  Author [______]  Year [____]-[____]          |
|                                                             |
| Clara Callan  Richard Bruce Wright  2001  4 copies  [Edit][Delete]|
+-------------------------------------------------------------+

+--------------------------------------+
| Reference                            |
| ISBN       [0002005018] (fixed)      |
| Title      [Clara Callan_________]   |
| Author     [Richard Bruce Wright_]   |
| Year       [2001]                    |
| Publisher  [HarperFlamingo Canada]   |
| Retail EUR [20.00]                   |
| Copies     [4]  (2 held or on loan)  |
| [ Save ]  [ Cancel ]                 |
+--------------------------------------+
```

- Field errors from the server (duplicate ISBN, copies below the committed count) are shown next to the field.
- Delete asks for confirmation and explains when it is refused.

### 11.9 S12 Desk

```
+-------------------------------------------------------------+
| Desk                                                         |
| Member email [anna@example.com]  or  ISBN [__________]       |
|                                                             |
| HOLDS TO COLLECT                                            |
|  Clara Callan     expires 19 Dec 14:05     [ Confirm pickup ]|
| ACTIVE LOANS                                                |
|  Decision in Normandy  due 02 Dec  15 days late  EUR 3.00   |
|                                          [ Record return ]  |
+-------------------------------------------------------------+
```

- Confirm pickup shows the new due date. Record return shows the final late fees.
- An expired hold cannot be confirmed; the screen says so.

### 11.10 S13 Loans history (Librarian)

- Table of holds and loans of all members, filtered by member email, ISBN and status, newest first, loaded page by page.
