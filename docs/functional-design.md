# Functional Design - Book Library Platform

17th December 2026

Version 1.0

Authors:

Enrico Schintu

## Contents

1. [Context and goals](#1-context-and-goals)
2. [Actors](#2-actors)
3. [Glossary](#3-glossary)
4. [Scope](#4-scope)
5. [Accounts and authentication](#5-accounts-and-authentication)
6. [Catalogue](#6-catalogue)
7. [Copies, holds, loans and waitlist](#7-copies-holds-loans-and-waitlist)
8. [Wallet](#8-wallet)
9. [Notifications](#9-notifications)
10. [Screens](#10-screens)

Source brief: [resources/interview-case-book-library-platform.pdf](../resources/interview-case-book-library-platform.pdf).
Seed data: [resources/books_sample.csv](../resources/books_sample.csv).

In this document is described what the platform does from the point of view of its users, while how it is built (data model, APIs, jobs, infrastructure) is described in the technical design.

---

## 1. Context and goals

The Royal Library of Belgium wants an online platform used by two kinds of users, the members, who find books in the catalogue, hold a copy online, collect it at the front desk and manage their wallet, and the librarians, who manage the catalogue and run the front desk where pickups and returns happen. The platform should support 100M references, 50k members and a small team of librarians. The first goal is the correctness of the business rules under concurrency, which means that two members can never get the same last copy, a member can never exceed the limits and every euro moved is tracked. The second goal is a catalogue search that stays fast at 100M references, and the third goal is a time-driven behaviour (hold expiry, late fees, reminders) that happens exactly once, even with several API instances and crashes. The last goal is a web front-end that shows a correct and up-to-date state, whereas visual polish, real payments, a real mail provider and mobile apps are not goals of the platform.

---

## 2. Actors

The actors that interact with the platform are the following:

| Actor | Description |
|---|---|
| Visitor | Not logged in. Can sign up, log in and reset a password. |
| Member | Signed-up user. Searches, holds, borrows, pays. |
| Librarian | Staff user, created by the seed only. Manages references and the front desk. |
| Payment provider | External system that confirms wallet top-ups. Mocked. It can call the platform more than once for the same payment. |
| Scheduler | The platform itself acting on time: expires holds, charges late fees, sends reminders. |

A librarian is not a member, which means that a librarian account cannot hold or borrow books.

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

## 4. Scope

The scope of the platform covers accounts and authentication, catalogue management and search, copies, holds, loans and waitlist, wallet and late fees, email notifications and the member and librarian web screens described in the chapter 10.

The items out of scope are the following:

- Real payments (the top-ups go through a mock payment provider)
- A real mail provider (the emails are delivered to a local mail catcher)
- Email verification at sign-up
- More than one library branch
- Languages other than English
- Visual design beyond clear and usable screens

---

## 5. Accounts and authentication

### 5.1 Sign-up (Member)

A visitor signs up with email and password, where the email should be unique (the platform compares it ignoring case and stores it in lowercase) and the password must have at least 10 characters. Once the sign-up is completed the member is logged in without any email verification, and starts with a wallet balance of €0.00.

### 5.2 Login, session and logout

The login is done with email and password, and when one of the two is wrong the platform returns always the same error message, in order to not reveal which accounts exist. The session survives a page reload and a browser restart until it expires after 7 days without activity, or 30 days after the login in any case, while the logout ends the session on the server so that it can no longer be used, even if someone kept a copy of it.

### 5.3 Password reset

From the Forgot password link the visitor enters an email, and the platform always answers with the same message ("if an account exists, we sent an email") whether the email exists or not. If the account exists then the platform sends an email with a reset link, which is valid for 1 hour and can be used once, while a new request invalidates the previous link. Once the new password is set the platform ends all the sessions of that account.

### 5.4 Librarians

Librarians cannot sign up, so the seed creates one librarian and its credentials are in the README. For the librarians the login, logout and session rules are the same as for members, and they can also reset their password.

### 5.5 Account deletion (Member)

A member can delete their own account after typing the password again, but the platform refuses the deletion while the member has an active hold or loan, or a negative balance, which means that the member has to return the books and settle the debt first. The deletion check and the deletion happen in one step, so a hold placed at the same moment cannot slip through: either the hold comes first and the deletion is refused, or the deletion comes first and the hold is refused.

On deletion the platform ends all the sessions, removes the waitlist entries and erases the email and the password, so the same email can sign up again. The past holds, loans and transactions are kept anonymised because the library needs its stock and money history, while a positive balance is forfeited and recorded as a closing transaction. A top-up confirmed by the payment provider after the deletion is not credited, so the platform records the payment as orphaned and logs it for a manual refund, and the provider still gets a positive answer in order to stop calling again.

---

## 6. Catalogue

### 6.1 Reference

A reference is described by the fields of the following table:

| Field | Rules |
|---|---|
| ISBN | Required, unique, ISBN-10 or ISBN-13 (digits, the last character may be the letter X). A final lowercase x is stored as uppercase X. Identifies the reference. Cannot be changed after creation. |
| Title | Required. |
| Author | Required. |
| Publication year | Optional. Between 1000 and the current year. A missing year means "unknown". |
| Publisher | Optional. |
| Retail price | Required, in euro, greater than €0. Default €20.00. |
| Number of copies | Integer, at least 0. Default 4. |

### 6.2 Librarian management

The librarian adds, edits and deletes references, and when the number of copies is lowered the platform refuses the change if it would go below the copies currently held or on loan. Raising the number of copies creates free copies, and the waiting members are served from the waitlist as described in the chapter 7.5. A reference cannot be deleted while it has an active hold or loan, and once it is deleted its waitlist entries are cancelled and the waiting members are told by email.

### 6.3 Search

Members and librarians search with three optional filters, title, author and publication year range (from, to, inclusive), where at least one filter is required and the year range excludes the references with an unknown year. Title and author match by word prefix, ignoring case and accents (example: the words harr pot match "Harry Potter and the Goblet of Fire"). All the typed words must match, and the words shorter than 2 characters are ignored, so typing a single letter does not start a search. Common words (stop-words such as "the", "of", "and", "a", "de", "la", "le", "der", "het") are ignored in title and author, both in the catalogue and in the typed text, so a search made only of such words counts as an empty filter.

The results are ordered by title, then ISBN, while a search with only the year range is ordered by year, then title, and each result shows title, author, year and whether a copy is free. The results load 20 at a time with Load more and without the total count, because counting millions of matches is slow and not useful. Load more continues right after the last result shown and not from a page number, which means that a reference added or deleted in the meantime never makes a result appear twice or go missing between two pages. The search must stay fast at 100M references, so no full scan of the catalogue is allowed, and how this is done is described in the technical design.

### 6.4 Seed

On start the platform loads the file books_sample.csv (10,000 rows) and one librarian, and running the seed again creates no duplicates because a reference is identified by its ISBN. An existing reference is left as it is, so the librarian edits survive a restart.

The data cleaning comes from an analysis of the file, where the first unnamed column is a row number that the seed ignores. In the file there are 522 rows that contain HTML entities (521 with &amp;amp; and 1 with &amp;lt;i&gt;...&amp;lt;/i&gt;), so the seed decodes the entities and then removes the HTML tags that appear after decoding. The row with id B00009ANY9 is not an ISBN (it is an Amazon ASIN), so it is skipped and logged, while the 3 ISBNs that end with a lowercase x are stored with an uppercase X and the 185 rows with year 0 are stored with an unknown year. In the file 378 title and author pairs appear with different ISBNs, and since they are different editions they stay separate references. Every seeded reference gets 4 copies and the default retail price of €20.00, because the file has no price.

---

## 7. Copies, holds, loans and waitlist

### 7.1 Availability

The free copies of a reference are computed with the following formula:

Free copies = number of copies - active holds - active loans

A copy is not a separate record that a member chooses, since the member holds "a copy" of a reference and the librarian hands over any physical item at the desk.

### 7.2 Placing a hold (Member, online)

A member places a hold on a reference, and the platform checks all the following rules together, at the same moment, and shows the related error when one of them fails:

| Rule | Error shown |
|---|---|
| The reference has at least one free copy | "No copy available, you can join the waitlist" |
| The member has fewer than 3 commitments (holds + loans) | "You already have 3 holds and loans" |
| The member has no active hold or loan of this reference | "You already have this book" |
| The balance is not negative | "Your balance is negative, top up first" |
| The balance is at least €3.00 | "Not enough balance, top up first" |

Before the check the platform charges any late day not charged yet (8.3), so the balance rules use the real balance. If the check passes then the platform does everything in one step: the hold is created as active with an expiry 48 hours later, €3.00 is charged to the wallet with a "hold fee" transaction, the member leaves the waitlist of that reference if they were on it, and then a "hold ready" email is queued. If two members race for the last copy exactly one of them gets it, while the other gets the "no copy available" answer.

### 7.3 Cancelling a hold (Member)

A member can cancel an active hold before the pickup and before its expiry time, and in this case the €3.00 fee is refunded with a "hold fee refund" transaction, then the copy becomes free and goes to the waitlist (7.5). A cancel asked after the expiry time is refused with "This hold has expired" (HOLD_EXPIRED), even if the scheduler has not processed the hold yet, and the hold follows the expiry rules of 7.4, so the fee is not refunded because, as in 7.4, the expiry time decides and not the job.

### 7.4 Hold expiry (Scheduler)

48 hours after creation an active hold that was not collected expires, which means that the fee is not refunded, the copy becomes free and goes to the waitlist (7.5), and a "hold expired" email is queued. A pickup confirmed or a cancel asked after the 48 hours is refused even if the scheduler has not run yet, because the expiry time decides and not the job.

### 7.5 Waitlist

A member can join the waitlist of a reference only when it has no free copy, and only if they do not already hold, borrow or wait for that reference, so if a copy is free then the join is refused with "A copy is available, place a hold instead" (COPY_AVAILABLE). Joining costs nothing at that moment and the waitlist entries do not count toward the limit of 3 commitments, while the Join waitlist button states that €3.00 will be charged automatically when a copy is assigned, and joining is the member's consent to that charge. A member can leave the waitlist at any time.

When a copy becomes free (return, hold cancellation, hold expiry, more copies added) the platform takes the first eligible member in order of joining and gives them a hold automatically, with the same effects as 7.2: 48 hours, €3.00 charged and "hold ready" email. The platform reads the list in order of joining, 20 entries at a time, until every free copy is assigned or the list runs out, so an eligible member far down the list is still found and several copies that free up together (example: the librarian adds copies) go to several members in one pass. A member is eligible if, at that moment, they pass the hold rules of 7.2 (fewer than 3 commitments, balance not negative and at least €3.00), while a member who is not eligible is skipped but keeps their place, so they can be served at the next free copy once eligible again. If nobody on the list is eligible then the copy stays free and anyone can hold it.

Every minute the platform checks the references that have both a free copy and waiting members and serves them as described above, which means that a free copy is never left idle while an eligible member waits. A skipped member who becomes eligible later (top-up, return, cancel) is served by that check within about one minute, if a copy of that reference is still free, and until then the free copy can be held by anyone. Joining and a copy freeing up at the same moment never leave a member waiting while a copy is free, because one of the two happens first: either the join is refused because the copy is free, or the member is already on the list when the copy is served.

### 7.6 Pickup (Librarian, desk)

At the desk the librarian finds the active holds of the member by member email and confirms the pickup, so the hold becomes "collected" and a loan starts. The due date is the Brussels calendar day 21 days after the pickup day, and the book is on time if it is returned before the end of that day.

### 7.7 Return (Librarian, desk)

Once the librarian has found the active loan, by member email or ISBN, and recorded the return, the platform charges first the late fees not yet charged up to the return day (8.3) and then the copy becomes free and goes to the waitlist (7.5). A loan already closed as purchased (8.4) cannot be returned, and in this case the desk shows "This book was purchased through late fees and belongs to the member" (LOAN_PURCHASED).

### 7.8 History

A member sees their own holds, loans and waitlist entries, active and past, with status and dates, while a librarian sees the same for every member, filtered by member email, ISBN and status. Holds and loans keep the title, author and ISBN they had when they were placed, so the history stays readable after the reference is deleted.

### 7.9 Lifecycles

The next diagrams show the lifecycle of a hold, of a loan and of a waitlist entry.

```mermaid
stateDiagram-v2
    [*] --> Active: placed online or promoted from waitlist (fee charged)
    Active --> Collected: librarian confirms pickup within 48h (loan starts)
    Active --> Cancelled: member cancels before expiry (fee refunded)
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

Every member has one wallet in euro, with cent precision, and the balance changes only through transactions. Each transaction stores its type, its amount (positive or negative), the resulting balance, the time and the record that caused it (payment, hold, loan), and the balance always equals the sum of the transactions. Transactions are never edited or deleted, and a charge that must be reversed is corrected with a new transaction of opposite sign that points to the same cause, like the hold fee refund of a cancelled hold.

The transaction types are the following:

| Transaction type | Amount | Cause |
|---|---|---|
| Top-up | + amount paid | Payment id |
| Hold fee | - €3.00 | Hold |
| Hold fee refund | + €3.00 | Hold |
| Late fee | - €0.20, one transaction per late day (the last one capped, 8.4) | Loan and the late day |
| Account closure | - remaining positive balance | Member |

The transaction list groups the late fees of a loan in one line that can be expanded, example: "Late fees · Decision in Normandy · 15 days · €3.00", and every daily transaction stays visible inside it.

### 8.2 Top-up

The member chooses an amount between €1.00 and €500.00 and pays through the mock payment provider, which confirms the payment by calling the platform with a payment id and the amount. The provider may call more than once for the same payment, so the wallet is credited once per payment id, and a repeated call with the same id and a different amount is rejected and logged. Each confirmation is signed by the provider with a secret shared with the platform, and a confirmation with a missing or wrong signature is rejected and logged, because without the signature anyone could credit any wallet. Every signed confirmation is recorded as a payment with its id, amount, member and outcome (credited, repeated or orphaned), and the top-up transaction points to that payment, while a confirmation that arrives after the account was deleted is not credited (5.5).

### 8.3 Late fees

The fee is €0.20 for each calendar day a loan is late, counted in Belgian time (Europe/Brussels, summer and winter time included), and a day that has started counts in full (example: a book due on 10 March and returned on 11 March at 00:05 is 1 day late). The scheduler charges each late day as its own transaction within a few minutes after midnight Brussels time, so the balance and the My loans screen show the fees as they build up, and each euro cent points to its loan and day. Before a hold is placed (online or from the waitlist) the platform charges first any late day not charged yet, so the hold logics always use the real balance, and the same happens at return, so the result does not depend on when the scheduler last ran. Each late day is charged exactly once, so two scheduler runs that overlap, or a run that happens at the same moment as a return or a hold, never charge the same day twice, while a day missed by the scheduler (example: the platform was down at midnight) is charged at its next run.

The late fees are never charged as one total at return, since the daily transactions are the record that can be audited, and the late fees of a loan always equal the sum of its daily transactions, so My loans and the wallet show the same charged amounts. Late fees can make the balance negative, and a negative balance blocks new holds (also from the waitlist) but not returns.

Example: due date 10 March, retail price €20.00.

| Day | Late days | Charged that day | Total fees |
|---|---|---|---|
| 10 March | 0 | €0.00 | €0.00 |
| 11 March | 1 | €0.20 | €0.20 |
| 12 March | 2 | €0.20 | €0.40 |
| 18 June (day 100) | 100 | €0.20 | €20.00, loan purchased |

### 8.4 Purchase by late fees

When the total late fees of a loan reach its retail price the member is treated as having bought the book, so the loan closes as "purchased", the copy leaves the stock (number of copies minus one) and no more fees are charged. The last charge is capped, so the total never exceeds the retail price. The purchase day is known at pickup, because it is the day the late fees reach the retail price, and the loan closes as purchased within a few minutes after midnight of that day. A purchased loan is closed for good, which means that it cannot be returned (7.7) and it is never purchased a second time, so the copy leaves the stock only once, while the waitlist is not served because no copy came back. The retail price used is the one of the reference when the loan started, so a later price edit does not change a running loan.

### 8.5 Holds and balance

A hold can never make the balance negative, because placing it needs at least €3.00 (7.2), and a member with a negative balance cannot place holds and is skipped on waitlists.

---

## 9. Notifications

### 9.1 Emails

The platform sends the emails of the following table:

| Email | When | Recipient |
|---|---|---|
| Hold ready | A hold is created, online or from the waitlist | Member |
| Hold expired | A hold expires after 48 hours | Member |
| Due soon | The Brussels calendar day 2 days before the due date, if the loan is still active | Member |
| Overdue | The Brussels calendar day 7 days after the due date, if the loan is still active | Member |
| Password reset | On request | Account owner |
| Waitlist cancelled | The reference was deleted | Member |

### 9.2 Delivery rules

Each email goes out once per event, and the platform should ensure that the same hold never gets two "hold ready" emails, even with several API instances or a job that crashes halfway. A send that fails is retried with growing delays, up to 8 attempts over about a day, and after the last attempt the email is marked failed and shown in the logs. If a member deletes the account before an email is sent then the email is dropped, while in the local setup all the emails land in Mailpit.

---

## 10. Screens

The wireframes show content and actions, not visual design.

### 10.1 Map

The screens of the platform are the following:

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

In the navigation bar the member sees Catalogue, My loans, Wallet (with balance) and Account, while the librarian sees Catalogue, Manage references, Desk and History, and both have Log out.

### 10.2 S1 Login, S2 Sign-up, S3 Forgot password, S4 Reset password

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

The S2 screen has the same fields plus a password rule hint and logs the member in on success, while the S3 screen has one email field and always shows "If an account exists, we sent you an email". The S4 screen opens from the email link and asks for the new password twice, and when the link is expired or already used the screen shows "link expired or already used".

### 10.3 S5 Catalogue search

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

The results update while typing, after a short pause, and a slower, older answer never replaces a newer one, while the filters are kept in the URL so that reload and back keep the search. The screen has four states: empty (no filter yet), loading, no results and error with retry. Load more appends the next 20 results under the ones already shown, and a result never appears twice, even if a librarian edits the catalogue between two clicks (6.3).

### 10.4 S6 Book page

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
| Join waitlist: EUR 3.00 charged automatically on assignment |
+-------------------------------------------------------------+
```

The page shows the Hold button when a copy is free and the Join waitlist button when none is free, while next to Join waitlist the page states that €3.00 will be charged automatically when a copy is assigned, and joining is the consent to that charge (7.5). When the member cannot act the button is disabled with the reason: 3 commitments reached, balance negative or below €3.00, already has this book, already waiting. After an action the page shows the new state from the server (availability, wallet balance in the nav bar), and when the server refuses (example: someone took the last copy a second earlier) the message explains why and the page refreshes. If a copy became free just before Join waitlist is pressed then the join is refused with "A copy is available, place a hold instead" (7.5) and the page shows the Hold button. Librarians see the same page without the member buttons, plus an Edit link.

### 10.5 S7 My loans

```
+-------------------------------------------------------------+
| My loans                                   3 of 3 used       |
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

The late fees shown are the ones charged so far, so they match the wallet, and cancelling a hold shows the €3.00 refund in the wallet right away. A cancel after the expiry time is refused with "This hold has expired", and the hold shows as expired with no refund (7.3).

### 10.6 S8 Wallet

```
+-------------------------------------------------------------+
| Wallet                                   Balance  EUR 4.00  |
|                                                             |
| Top up  [ 20.00 ] EUR   [ Pay ]                             |
|                                                             |
| 17 Dec 14:05  Hold fee   Clara Callan                 -3.00 |
| [-] Late fees  Decision in Normandy, 15 days          -3.00 |
|       17 Dec 00:03  Late fee  day 17 Dec              -0.20 |
|       16 Dec 00:02  Late fee  day 16 Dec              -0.20 |
|       ...                                                   |
| 01 Dec 18:00  Top-up     payment pay_8f3c...         +10.00 |
+-------------------------------------------------------------+
```

The Pay button goes through the mock payment provider, and the balance updates once the payment is confirmed, while a repeated confirmation does not add money twice. Each transaction names its cause, and the late fees of a loan are grouped in one line which expands to show every daily transaction (8.1). When the balance is negative the page says that holds are blocked until a top-up.

### 10.7 S9 Account

The screen shows email and role, with the Log out and Delete account buttons. Delete asks for the password and explains when it is refused (the active holds and loans to close first, or the amount to top up to bring the balance back to €0.00), and it also says that a positive balance is lost and that the waitlist entries are removed.

### 10.8 S10 Manage references and S11 Reference form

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

The field errors from the server (duplicate ISBN, copies below the committed count) are shown next to the field, while Delete asks for confirmation and explains when it is refused.

### 10.9 S12 Desk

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

Confirm pickup shows the new due date and Record return shows the final late fees. A hold past its expiry time shows as expired, even if the scheduler has not processed it yet, and in this case the hold cannot be confirmed and the screen says so. A loan closed as purchased cannot be returned, and the screen says that the book now belongs to the member (7.7).

### 10.10 S13 Loans history (Librarian)

The screen shows a table of holds and loans of all members, filtered by member email, ISBN and status, newest first, loaded page by page.
