import fc from "fast-check";
import { accruedLateFee, lateFeeEntries, maxLateDays } from "#src/modules/wallet/domain/late-fees";
import { sumCents } from "#src/shared/domain/money";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

const retailPrice = fc.integer({ min: 1, max: 100000 });
const lateDaysCount = fc.integer({ min: 0, max: 2000 });

describe("accruedLateFee properties", () => {
  it("stays between zero and the retail price", async () => {
    await fc.assert(
      fc.property(lateDaysCount, retailPrice, (days, price) => {
        const fee = accruedLateFee(days, price);
        expect(fee).toBeGreaterThanOrEqual(0);
        expect(fee).toBeLessThanOrEqual(price);
      }),
    );
  });

  it("never decreases when a late day is added", async () => {
    await fc.assert(
      fc.property(lateDaysCount, retailPrice, (days, price) => {
        expect(accruedLateFee(days + 1, price)).toBeGreaterThanOrEqual(accruedLateFee(days, price));
      }),
    );
  });

  it("reaches the retail price exactly at maxLateDays", async () => {
    await fc.assert(
      fc.property(retailPrice, (price) => {
        expect(accruedLateFee(maxLateDays(price), price)).toBe(price);
        expect(accruedLateFee(maxLateDays(price) - 1, price)).toBeLessThan(price);
      }),
    );
  });
});

describe("lateFeeEntries properties", () => {
  itWithTemporal("sums to the accrued fee for any split into consecutive ranges", async () => {
    const priceWithSplit = retailPrice.chain((price) =>
      fc.record({
        price: fc.constant(price),
        cutPoints: fc.array(fc.integer({ min: 0, max: maxLateDays(price) }), { maxLength: 6 }),
      }),
    );
    await fc.assert(
      fc.property(priceWithSplit, ({ price, cutPoints }) => {
        const boundaries = [0, ...[...cutPoints].sort((a, b) => a - b), maxLateDays(price)];
        const amounts = boundaries.slice(1).flatMap((toDay, index) => {
          const previousBoundary = boundaries[index] ?? 0;
          return lateFeeEntries({
            dueDate: "2027-01-01",
            fromDay: previousBoundary + 1,
            toDay,
            retailPriceCents: price,
            lateFeesCents: accruedLateFee(previousBoundary, price),
          }).map((entry) => entry.amountCents);
        });
        expect(sumCents(amounts)).toBe(accruedLateFee(maxLateDays(price), price));
        expect(amounts.every((amount) => amount > 0)).toBe(true);
      }),
    );
  });
});
