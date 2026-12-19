import type { MemberStanding } from "#src/modules/circulation/domain/hold-eligibility";

export type HoldRefusal =
  | { reason: "MEMBER_NOT_ELIGIBLE"; standing: MemberStanding | null }
  | { reason: "REFERENCE_NOT_FOUND" | "NO_FREE_COPY" | "ALREADY_HAS_REFERENCE" };

export class HoldRefused extends Error {
  constructor(readonly refusal: HoldRefusal) {
    super(`Hold refused: ${refusal.reason}`);
    this.name = "HoldRefused";
  }
}
