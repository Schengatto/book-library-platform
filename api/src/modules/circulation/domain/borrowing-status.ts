export const BORROWING_STATUSES = ["HELD", "ON_LOAN", "RETURNED", "PURCHASED", "CANCELLED", "EXPIRED"] as const;

export type BorrowingStatus = (typeof BORROWING_STATUSES)[number];

export const BORROWING_SOURCES = ["ONLINE", "WAITLIST"] as const;

export type BorrowingSource = (typeof BORROWING_SOURCES)[number];

export type ReleaseStatus = "CANCELLED" | "EXPIRED" | "RETURNED" | "PURCHASED";
