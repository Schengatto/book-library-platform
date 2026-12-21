import { z } from "zod";
import {
  CAUSE_KINDS,
  TRANSACTION_TYPES,
  type TransactionCause,
  type TransactionType,
} from "#src/modules/wallet/domain/transaction-types";

export const WALLET_PAGE_SIZE = 20;
export const LATE_FEE_ROWS_PAGE_SIZE = 50;

export interface RawTransactionLine {
  kind: "TRANSACTION";
  id: string;
  type: TransactionType;
  amountCents: number;
  cause: TransactionCause;
  createdAt: Date;
}

export interface RawLateFeeGroup {
  kind: "LATE_FEES";
  borrowingId: string;
  days: number;
  totalCents: number;
  lastAt: Date;
  lastId: string;
}

export type RawWalletLine = RawTransactionLine | RawLateFeeGroup;

const transactionLineSchema = z
  .strictObject({
    kind: z.literal("TRANSACTION"),
    id: z.string(),
    type: z.enum(TRANSACTION_TYPES),
    amountCents: z.int(),
    cause: z.strictObject({ kind: z.enum(CAUSE_KINDS), id: z.string(), day: z.iso.date().optional() }),
    title: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "WalletTransactionLine" });

const lateFeeGroupLineSchema = z
  .strictObject({
    kind: z.literal("LATE_FEES"),
    borrowingId: z.string(),
    title: z.string().nullable(),
    days: z.int(),
    totalCents: z.int(),
    lastAt: z.iso.datetime(),
  })
  .meta({ id: "WalletLateFeeGroupLine" });

export const walletLineSchema = z.discriminatedUnion("kind", [transactionLineSchema, lateFeeGroupLineSchema]);

export type WalletLine = z.infer<typeof walletLineSchema>;

export interface LinePosition {
  at: Date;
  id: string;
}

export interface MergedWalletPage {
  page: RawWalletLine[];
  hasMore: boolean;
}

export function positionOf(line: RawWalletLine): LinePosition {
  return line.kind === "TRANSACTION" ? { at: line.createdAt, id: line.id } : { at: line.lastAt, id: line.lastId };
}

function compareNewestFirst(left: RawWalletLine, right: RawWalletLine): number {
  const leftPosition = positionOf(left);
  const rightPosition = positionOf(right);
  const byTime = rightPosition.at.getTime() - leftPosition.at.getTime();
  if (byTime !== 0) {
    return byTime;
  }
  if (rightPosition.id === leftPosition.id) {
    return 0;
  }
  return rightPosition.id > leftPosition.id ? 1 : -1;
}

export function mergeWalletLines(
  transactions: RawTransactionLine[],
  groups: RawLateFeeGroup[],
  pageSize: number = WALLET_PAGE_SIZE,
): MergedWalletPage {
  const merged = [...transactions, ...groups].sort(compareNewestFirst);
  return { page: merged.slice(0, pageSize), hasMore: merged.length > pageSize };
}

export function titleSourceOf(line: RawWalletLine): string | null {
  if (line.kind === "LATE_FEES") {
    return line.borrowingId;
  }
  return line.cause.kind === "BORROWING" ? line.cause.id : null;
}

export function toWalletLine(line: RawWalletLine, titles: ReadonlyMap<string, string>): WalletLine {
  const sourceId = titleSourceOf(line);
  const title = sourceId === null ? null : (titles.get(sourceId) ?? null);
  if (line.kind === "LATE_FEES") {
    return {
      kind: "LATE_FEES",
      borrowingId: line.borrowingId,
      title,
      days: line.days,
      totalCents: line.totalCents,
      lastAt: line.lastAt.toISOString(),
    };
  }
  return {
    kind: "TRANSACTION",
    id: line.id,
    type: line.type,
    amountCents: line.amountCents,
    cause: line.cause,
    title,
    createdAt: line.createdAt.toISOString(),
  };
}
