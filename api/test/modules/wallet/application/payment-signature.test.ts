import { createHmac } from "node:crypto";
import {
  SIGNATURE_WINDOW_SECONDS,
  signPaymentConfirmation,
  verifyPaymentSignature,
} from "#src/modules/wallet/application/payment-signature";

describe("payment signature", () => {
  const secret = "shared-secret";
  const nowSeconds = 1_800_000_000;
  const timestamp = String(nowSeconds);
  const rawBody = Buffer.from('{"paymentId":"pay_abc","amountCents":2000}');
  const signature = signPaymentConfirmation(secret, timestamp, rawBody);
  const check = (overrides: Partial<Parameters<typeof verifyPaymentSignature>[0]> = {}) =>
    verifyPaymentSignature({ secret, timestamp, signature, rawBody, nowSeconds, ...overrides });

  it("signs the timestamp, a dot and the raw body as lowercase hex HMAC-SHA256", () => {
    const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody.toString()}`).digest("hex");

    expect(signature).toBe(expected);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it("signs a string body like the same bytes", () => {
    expect(signPaymentConfirmation(secret, timestamp, rawBody.toString())).toBe(signature);
  });

  it("accepts a good signature", () => {
    expect(check()).toBe(true);
  });

  it("rejects a body changed by one byte", () => {
    expect(check({ rawBody: Buffer.from('{"paymentId":"pay_abc","amountCents":2001}') })).toBe(false);
  });

  it("rejects another secret and another timestamp", () => {
    expect(check({ secret: "other-secret" })).toBe(false);
    expect(check({ timestamp: String(nowSeconds - 1) })).toBe(false);
  });

  it.each(["", "abc", signature.slice(0, 63), `${signature}0`, signature.toUpperCase(), `${signature.slice(0, 63)}z`])(
    "rejects the malformed signature %j",
    (malformed) => {
      expect(check({ signature: malformed })).toBe(false);
    },
  );

  it("accepts a timestamp on the edge of the window and refuses one second beyond, older or newer", () => {
    const edgeOld = String(nowSeconds - SIGNATURE_WINDOW_SECONDS);
    const edgeNew = String(nowSeconds + SIGNATURE_WINDOW_SECONDS);
    const tooOld = String(nowSeconds - SIGNATURE_WINDOW_SECONDS - 1);
    const tooNew = String(nowSeconds + SIGNATURE_WINDOW_SECONDS + 1);
    const signedAt = (value: string) => ({ timestamp: value, signature: signPaymentConfirmation(secret, value, rawBody) });

    expect(check(signedAt(edgeOld))).toBe(true);
    expect(check(signedAt(edgeNew))).toBe(true);
    expect(check(signedAt(tooOld))).toBe(false);
    expect(check(signedAt(tooNew))).toBe(false);
  });

  it.each(["", "12.5", "-1", "1e9", " 1800000000", "0x10"])("rejects the timestamp %j even when it is signed", (badTimestamp) => {
    expect(check({ timestamp: badTimestamp, signature: signPaymentConfirmation(secret, badTimestamp, rawBody) })).toBe(false);
  });
});
