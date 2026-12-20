import { Types, type Connection } from "mongoose";
import { AppError } from "#src/shared/errors/app-error";
import type { StoredWalletTransaction } from "#src/modules/wallet/infrastructure/ledger-repository";
import { decodeWalletCursor, encodeWalletCursor } from "#src/modules/wallet/infrastructure/wallet-cursor";
import {
  createWalletReadRepository,
  type LateFeeGroupRow,
} from "#src/modules/wallet/infrastructure/wallet-read-repository";
import {
  LATE_FEE_ROWS_PAGE_SIZE,
  WALLET_PAGE_SIZE,
  mergeWalletLines,
  positionOf,
  titleSourceOf,
  toWalletLine,
  type RawLateFeeGroup,
  type RawTransactionLine,
  type WalletLine,
} from "./wallet-lines";

export interface WalletQueryDependencies {
  connection: Connection;
}

export interface WalletPage {
  balanceCents: number;
  lines: WalletLine[];
  nextCursor: string | null;
}

export interface LateFeeRow {
  id: string;
  amountCents: number;
  day: string | undefined;
  createdAt: string;
}

export interface LateFeeRowsPage {
  rows: LateFeeRow[];
  nextCursor: string | null;
}

export interface WalletQuery {
  getWalletPage: (memberId: string, cursor?: string) => Promise<WalletPage>;
  getLateFeeRows: (memberId: string, borrowingId: string, cursor?: string) => Promise<LateFeeRowsPage>;
}

const toRawTransaction = (row: StoredWalletTransaction): RawTransactionLine => ({
  kind: "TRANSACTION",
  id: row._id.toHexString(),
  type: row.type,
  amountCents: row.amountCents,
  cause: row.cause,
  createdAt: row.createdAt,
});

const toRawGroup = (group: LateFeeGroupRow): RawLateFeeGroup => ({
  kind: "LATE_FEES",
  borrowingId: group.borrowingId,
  days: group.days,
  totalCents: group.totalCents,
  lastAt: group.lastAt,
  lastId: group.lastId.toHexString(),
});

const toLateFeeRow = (row: StoredWalletTransaction): LateFeeRow => ({
  id: row._id.toHexString(),
  amountCents: row.amountCents,
  day: row.cause.day,
  createdAt: row.createdAt.toISOString(),
});

export function createWalletQuery({ connection }: WalletQueryDependencies): WalletQuery {
  const wallet = createWalletReadRepository(connection);

  return {
    async getWalletPage(memberId, cursor) {
      const after = cursor === undefined ? null : decodeWalletCursor(cursor);
      const memberObjectId = new Types.ObjectId(memberId);
      const fetchSize = WALLET_PAGE_SIZE + 1;
      const [balanceCents, transactionRows, groupRows] = await Promise.all([
        wallet.findBalance(memberObjectId),
        wallet.findTransactionRows(memberObjectId, after, fetchSize),
        wallet.findLateFeeGroups(memberObjectId, after, fetchSize),
      ]);
      const { page, hasMore } = mergeWalletLines(transactionRows.map(toRawTransaction), groupRows.map(toRawGroup));
      const titleSources = page.map(titleSourceOf).filter((sourceId) => sourceId !== null);
      const titles = await wallet.findTitles([...new Set(titleSources)]);
      const lastLine = page.at(-1);
      const lastPosition = lastLine ? positionOf(lastLine) : null;
      return {
        balanceCents,
        lines: page.map((line) => toWalletLine(line, titles)),
        nextCursor: hasMore && lastPosition ? encodeWalletCursor(lastPosition.at, lastPosition.id) : null,
      };
    },

    async getLateFeeRows(memberId, borrowingId, cursor) {
      const after = cursor === undefined ? null : decodeWalletCursor(cursor);
      const memberObjectId = new Types.ObjectId(memberId);
      if (!(await wallet.isLoanOfMember(memberObjectId, new Types.ObjectId(borrowingId)))) {
        throw new AppError("NOT_FOUND", 404, "Loan not found");
      }
      const fetched = await wallet.findLateFeeRows(memberObjectId, borrowingId, after, LATE_FEE_ROWS_PAGE_SIZE + 1);
      const pageRows = fetched.slice(0, LATE_FEE_ROWS_PAGE_SIZE);
      const lastRow = pageRows.at(-1);
      return {
        rows: pageRows.map(toLateFeeRow),
        nextCursor: fetched.length > LATE_FEE_ROWS_PAGE_SIZE && lastRow ? encodeWalletCursor(lastRow.createdAt, lastRow._id.toHexString()) : null,
      };
    },
  };
}
