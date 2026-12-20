export type WaitlistStatus = "WAITING" | "PROMOTED" | "LEFT" | "CANCELLED";

export interface WaitlistEntry {
  referenceId: string;
  isbn: string;
  title: string;
  author: string;
  status: WaitlistStatus;
  position: number;
  joinedAt: string;
}

export interface ClosedWaitlistEntry {
  referenceId: string;
  isbn: string;
  title: string;
  author: string;
  status: WaitlistStatus;
  joinedAt: string;
  closedAt: string | null;
}

export interface MyWaitlist {
  position: number;
}
