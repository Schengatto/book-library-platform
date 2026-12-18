---
name: mongo-persistence
description: Use when writing Mongoose models, repositories, transactions, state changes, indexes, idempotent writes or outbox events in the api. Covers connection.transaction(), conditional updates, lean reads, autoIndex false, idempotency keys and the outbox.
---

# Mongo persistence

Sources: TD 1.1, 2 (Database row), 4 (data model), 5 (consistency), 9 (outbox). Connection helper: `api/src/shared/db` (`connectMongo(url)`).

## Transactions

- Wrap multi-document changes in `connection.transaction(async (session) => ...)`. It retries on transient errors and write conflicts and resets document state. Do not write your own retry loop.
- Pass `session` to every read and write inside the callback.
- The business change, the ledger insert and the outbox row go in the same transaction.
- Keep the transaction short: no network call, no email, no queue add inside.
- MongoDB runs as a replica set (needed for transactions), also in tests (`MongoMemoryReplSet`).

## Conditional updates guard every state change

The filter carries the precondition; the update applies only if it still holds. Never read, check in JS, then write.

```ts
users.findOneAndUpdate(
  { _id, role: "MEMBER", commitments: { $lt: 3 }, balanceCents: { $gte: 300 } },
  { $inc: { commitments: 1, balanceCents: -300 } },
  { session })
```

- No match means the guard failed. Read once afterwards only to pick the precise error code.
- A status change filters on the expected current status: `{ _id, status: "HELD" }`. The caller that gets `null` lost the race and stops.
- Use `$inc` for counters (`committed`, `commitments`, `waitingCount`, `balanceCents`), never read-modify-write.

## Reads

- Use `.lean()` on reads. Return plain objects, map them to domain types in the repository.
- Repositories hold queries; services hold rules and transactions. The wallet repository exposes insert and read only.

## Indexes

- `autoIndex` is false. Indexes are created by `seed.ts` (`syncAllIndexes`), not at model load.
- Declare each index next to its schema, with the unique and partial options the design asks for (TD 4).
- Tests that need an index create it explicitly.

## Idempotency keys

A unique index on `idempotencyKey` makes a charge happen at most once, whoever retries. Insert, and treat a duplicate key as "already done".

- `topup:{paymentId}`, `hold-fee:{borrowingId}`, `hold-refund:{borrowingId}`, `late-fee:{borrowingId}:{YYYY-MM-DD}`, `closure:{userId}`.
- Jobs are catch-up queries ("everything due up to now") made idempotent by conditional updates and keys, so a repeated or concurrent run is harmless.

## Outbox

- A domain event with an email is written to `emailOutbox` with a unique `eventKey` in the same transaction as the change. A duplicate `eventKey` is ignored.
- Examples: `hold-ready:{borrowingId}`, `due-soon:{id}`, `overdue-7d:{id}`.
- The relay moves PENDING rows to the queue `emails` (TD 9). BullMQ job ids cannot contain `:`; replace with `.`.

## Time

Stamp business fields with `BusinessClock.now()`, never `new Date()`. Brussels days only through `shared/brussels-time.ts`.
