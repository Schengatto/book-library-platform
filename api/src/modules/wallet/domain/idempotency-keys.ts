export const topUpKey = (paymentId: string): string => `topup:${paymentId}`;

export const holdFeeKey = (borrowingId: string): string => `hold-fee:${borrowingId}`;

export const holdRefundKey = (borrowingId: string): string => `hold-refund:${borrowingId}`;

export const lateFeeKey = (borrowingId: string, day: string): string => `late-fee:${borrowingId}:${day}`;

export const closureKey = (userId: string): string => `closure:${userId}`;
