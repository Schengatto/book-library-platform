---
name: domain-rules
description: Use when writing or changing circulation (holds, loans, waitlist, pickup, return, expiry) or wallet code (top-up, hold fee, late fees, purchase, ledger, balance), or when choosing a business error code. Lists the invariants and points to the FD and TD sections that define them.
---

# Domain rules

Read the section of the design you touch before coding. This skill lists what must never break; the documents hold the full rules.

## Sources

- Holds, loans, waitlist, lifecycles: FD 7.1 to 7.9; TD 5.1 to 5.6.
- Wallet, late fees, purchase: FD 8.1 to 8.5; TD 4.6, 8.1, 8.2.
- Brussels days: TD 7.3. Clocks: TD 7.1.
- Error codes: TD 11 (end of the section).

## Circulation invariants

- Free copies = copies - active holds - active loans. `committed` on the reference counts holds plus loans and never exceeds `copies`.
- A member has at most 3 commitments (holds plus loans). `commitments` on the user mirrors this.
- A member has at most one active hold or loan per reference; the partial unique index enforces it.
- Placing a hold is one transaction: reconcile late fees, charge the user conditionally, take a copy conditionally, insert the borrowing, insert the `HOLD_FEE` transaction, close the member's waitlist entry, write the outbox event (TD 5.1).
- Cancel, expiry and return share one release function inside a transaction; the first step is a conditional status change, so only one caller wins (TD 5.2, 5.3).
- A hold expires 48 hours after creation, measured on the BusinessClock.
- A member with a negative balance cannot hold and is skipped on waitlists (FD 8.5).
- A loan already closed as purchased cannot be returned.

## Wallet invariants

- Amounts are integer cents.
- `walletTransactions` is append-only: the wallet repository exposes only insert and read. No update, no delete.
- A correction is a new transaction of opposite sign pointing to the same cause, example `HOLD_FEE_REFUND` for a cancelled hold.
- `balanceCents` is updated in the same transaction as the insert. It is a cache of the ledger. On a mismatch the ledger wins and the cache is rebuilt.
- `balanceAfterCents` of a transaction is the balance right after it.
- Every charge has a unique `idempotencyKey` (TD 4.6): `topup:{paymentId}`, `hold-fee:{borrowingId}`, `hold-refund:{borrowingId}`, `late-fee:{borrowingId}:{YYYY-MM-DD}`, `closure:{userId}`.
- Late fees accrue one transaction per late Brussels day and never exceed the retail price (FD 8.3, 8.4).
- Late fees are charged before any balance check and before a return (reconcile first).

## Error codes

Business codes, all HTTP 409: `LIMIT_REACHED`, `BALANCE_TOO_LOW`, `NO_COPY_AVAILABLE`, `ALREADY_HAS_REFERENCE`, `ALREADY_WAITING`, `HOLD_EXPIRED`, `LOAN_PURCHASED`, `COPY_AVAILABLE`.

- `LIMIT_REACHED` and `BALANCE_TOO_LOW` come from one conditional update; read the user once after a miss to tell which one (message differs).
- `HOLD_EXPIRED`: cancel after the expiry. `LOAN_PURCHASED`: return of a purchased loan. `COPY_AVAILABLE`: join a waitlist while a copy is free.

## Testing the rules

One rule is tested in one place only. Pick the level in the `testing` skill: pure rules in domain unit tests, flows in BDD, races in concurrency tests.
