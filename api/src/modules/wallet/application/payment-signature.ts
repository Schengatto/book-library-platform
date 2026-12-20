import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_WINDOW_SECONDS = 300;

const HEX_SHA256_LENGTH = 64;
const HEX_SHA256_PATTERN = /^[0-9a-f]{64}$/;
const UNIX_SECONDS_PATTERN = /^\d{1,12}$/;

export interface PaymentSignatureCheck {
  secret: string;
  timestamp: string;
  signature: string;
  rawBody: Buffer | string;
  nowSeconds: number;
}

export function signPaymentConfirmation(secret: string, timestamp: string, rawBody: Buffer | string): string {
  return createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest("hex");
}

export function verifyPaymentSignature({ secret, timestamp, signature, rawBody, nowSeconds }: PaymentSignatureCheck): boolean {
  if (!UNIX_SECONDS_PATTERN.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > SIGNATURE_WINDOW_SECONDS) {
    return false;
  }
  if (signature.length !== HEX_SHA256_LENGTH || !HEX_SHA256_PATTERN.test(signature)) {
    return false;
  }
  const expected = Buffer.from(signPaymentConfirmation(secret, timestamp, rawBody), "hex");
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}
