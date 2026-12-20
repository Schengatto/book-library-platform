import type { LateFeeGroupLine, TransactionLine, WalletPage } from "#src/api/wallet";

export function transactionLine(overrides: Partial<TransactionLine> = {}): TransactionLine {
  return {
    kind: "TRANSACTION",
    id: "tx-1",
    type: "TOP_UP",
    amountCents: 1000,
    cause: { kind: "PAYMENT", id: "pay_8f3c91ab" },
    title: null,
    createdAt: "2026-12-01T17:00:00.000Z",
    ...overrides,
  };
}

export function lateFeeGroupLine(overrides: Partial<LateFeeGroupLine> = {}): LateFeeGroupLine {
  return {
    kind: "LATE_FEES",
    borrowingId: "loan-1",
    title: "Decision in Normandy",
    days: 15,
    totalCents: -300,
    lastAt: "2026-12-17T00:03:00.000Z",
    ...overrides,
  };
}

export function walletPage(overrides: Partial<WalletPage> = {}): WalletPage {
  return { balanceCents: 400, lines: [], nextCursor: null, ...overrides };
}
