import { z } from "zod";

const bookData = { title: z.string().min(1), author: z.string().min(1) };
const brusselsDay = z.iso.date();

export const holdReadyDataSchema = z.object({ ...bookData, holdExpiresAt: z.iso.datetime() }).strict();
export const holdExpiredDataSchema = z.object(bookData).strict();
export const waitlistCancelledDataSchema = z.object(bookData).strict();
export const dueSoonDataSchema = z.object({ ...bookData, dueDate: brusselsDay }).strict();
export const overdueDataSchema = z.object({ ...bookData, dueDate: brusselsDay }).strict();
export const passwordResetDataSchema = z.object({ resetUrl: z.url({ protocol: /^https?$/ }) }).strict();

export type HoldReadyData = z.infer<typeof holdReadyDataSchema>;
export type HoldExpiredData = z.infer<typeof holdExpiredDataSchema>;
export type WaitlistCancelledData = z.infer<typeof waitlistCancelledDataSchema>;
export type DueSoonData = z.infer<typeof dueSoonDataSchema>;
export type OverdueData = z.infer<typeof overdueDataSchema>;
export type PasswordResetData = z.infer<typeof passwordResetDataSchema>;
