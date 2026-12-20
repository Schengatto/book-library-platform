import { HOLD_FEE_CENTS } from "#src/modules/wallet/domain/fees";

export const MAX_COMMITMENTS = 3;

export type MemberRefusal = "LIMIT_REACHED" | "NEGATIVE" | "BELOW_HOLD_FEE" | "ELIGIBLE";

export interface MemberStanding {
  commitments: number;
  balanceCents: number;
}

export function explainMemberRefusal({ commitments, balanceCents }: MemberStanding): MemberRefusal {
  if (commitments >= MAX_COMMITMENTS) {
    return "LIMIT_REACHED";
  }
  if (balanceCents < 0) {
    return "NEGATIVE";
  }
  return balanceCents < HOLD_FEE_CENTS ? "BELOW_HOLD_FEE" : "ELIGIBLE";
}

export function isSkippableRefusal(outcome: MemberRefusal): boolean {
  return outcome !== "ELIGIBLE";
}
