export const TRANSACTION_TYPES = ["TOP_UP", "HOLD_FEE", "HOLD_FEE_REFUND", "LATE_FEE", "ACCOUNT_CLOSURE"] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const CAUSE_KINDS = ["PAYMENT", "BORROWING", "USER"] as const;

export type CauseKind = (typeof CAUSE_KINDS)[number];

export interface TransactionCause {
  kind: CauseKind;
  id: string;
  day?: string;
}
