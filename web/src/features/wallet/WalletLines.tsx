import type { TransactionLine, WalletLine, WalletTransactionType } from "#src/api/wallet";
import { formatBrusselsDateTime } from "#src/components/format-date";
import { LateFeeGroup } from "./LateFeeGroup";
import { formatSignedEuros } from "./signed-euros";

const TRANSACTION_LABELS: Record<WalletTransactionType, string> = {
  TOP_UP: "Top-up",
  HOLD_FEE: "Hold fee",
  HOLD_FEE_REFUND: "Hold fee refund",
  ACCOUNT_CLOSURE: "Account closure",
};

const PAYMENT_ID_VISIBLE_LENGTH = 8;

function shortPaymentId(paymentId: string): string {
  return paymentId.length > PAYMENT_ID_VISIBLE_LENGTH ? `${paymentId.slice(0, PAYMENT_ID_VISIBLE_LENGTH)}...` : paymentId;
}

function causeText(line: TransactionLine): string | null {
  if (line.type === "TOP_UP") {
    return `payment ${shortPaymentId(line.cause.id)}`;
  }
  return line.title;
}

function TransactionRow({ line }: { line: TransactionLine }) {
  const cause = causeText(line);
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="text-gray-600">{formatBrusselsDateTime(line.createdAt)}</span>
      <span className="font-semibold">{TRANSACTION_LABELS[line.type]}</span>
      {cause === null ? null : <span className="text-gray-600">{cause}</span>}
      <span className="ml-auto">{formatSignedEuros(line.amountCents)}</span>
    </li>
  );
}

export function WalletLines({ lines }: { lines: WalletLine[] }) {
  return (
    <ul className="divide-y divide-brand-100">
      {lines.map((line) =>
        line.kind === "LATE_FEES" ? (
          <LateFeeGroup key={`late-fees-${line.borrowingId}`} group={line} />
        ) : (
          <TransactionRow key={line.id} line={line} />
        ),
      )}
    </ul>
  );
}
