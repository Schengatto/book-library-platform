export const PAYMENT_STATUSES = ["PENDING", "SUCCEEDED", "ORPHANED"] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_OUTCOMES = ["CREDITED", "REPEATED", "ORPHANED"] as const;

export type PaymentOutcome = (typeof PAYMENT_OUTCOMES)[number];

export interface ConfirmablePayment {
  amountCents: number;
  status: PaymentStatus;
}

export type ConfirmationJudgement<Payment extends ConfirmablePayment> =
  | { verdict: "UNKNOWN" | "MISMATCH" | "REPEATED" }
  | { verdict: "CREDIT"; payment: Payment };

export function judgeConfirmation<Payment extends ConfirmablePayment>(
  payment: Payment | null,
  confirmedAmountCents: number,
): ConfirmationJudgement<Payment> {
  if (payment === null) {
    return { verdict: "UNKNOWN" };
  }
  if (payment.amountCents !== confirmedAmountCents) {
    return { verdict: "MISMATCH" };
  }
  return payment.status === "PENDING" ? { verdict: "CREDIT", payment } : { verdict: "REPEATED" };
}
