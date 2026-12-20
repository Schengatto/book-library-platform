import {
  mergeWalletLines,
  toWalletLine,
  type RawLateFeeGroup,
  type RawTransactionLine,
} from "#src/modules/wallet/application/wallet-lines";

const hexId = (index: number): string => index.toString(16).padStart(24, "0");
const minutes = (offset: number): Date => new Date(Date.UTC(2027, 2, 1, 10, offset));

const transaction = (index: number, createdAt: Date): RawTransactionLine => ({
  kind: "TRANSACTION",
  id: hexId(index),
  type: "TOP_UP",
  amountCents: 100,
  cause: { kind: "PAYMENT", id: hexId(900 + index) },
  createdAt,
});

const group = (borrowingIndex: number, lastAt: Date, lastIndex: number): RawLateFeeGroup => ({
  kind: "LATE_FEES",
  borrowingId: hexId(borrowingIndex),
  days: 15,
  totalCents: -300,
  lastAt,
  lastId: hexId(lastIndex),
});

describe("mergeWalletLines", () => {
  it("orders by createdAt descending and breaks ties with the id descending", () => {
    const { page } = mergeWalletLines(
      [transaction(1, minutes(5)), transaction(3, minutes(7)), transaction(2, minutes(7))],
      [],
    );

    expect(page.map((line) => (line.kind === "TRANSACTION" ? line.id : ""))).toEqual([hexId(3), hexId(2), hexId(1)]);
  });

  it("places a late fee group at the position of its newest row", () => {
    const { page } = mergeWalletLines(
      [transaction(1, minutes(9)), transaction(2, minutes(3))],
      [group(50, minutes(6), 40)],
    );

    expect(page.map((line) => line.kind)).toEqual(["TRANSACTION", "LATE_FEES", "TRANSACTION"]);
  });

  it("places a group before a transaction of the same instant when its newest row has the greater id", () => {
    const { page } = mergeWalletLines([transaction(10, minutes(4))], [group(50, minutes(4), 20)]);

    expect(page.map((line) => line.kind)).toEqual(["LATE_FEES", "TRANSACTION"]);
  });

  it("cuts at the page size and says whether more lines exist", () => {
    const transactions = Array.from({ length: 21 }, (_, index) => transaction(index + 1, minutes(index)));

    const full = mergeWalletLines(transactions, []);
    const exact = mergeWalletLines(transactions.slice(0, 20), []);

    expect(full.page).toHaveLength(20);
    expect(full.hasMore).toBe(true);
    expect(exact.page).toHaveLength(20);
    expect(exact.hasMore).toBe(false);
  });
});

describe("toWalletLine", () => {
  const titles = new Map([[hexId(50), "Dune"]]);

  it("takes the title of a borrowing cause and of a late fee group from the snapshot", () => {
    const holdFee: RawTransactionLine = {
      ...transaction(1, minutes(1)),
      type: "HOLD_FEE",
      cause: { kind: "BORROWING", id: hexId(50) },
    };

    expect(toWalletLine(holdFee, titles)).toMatchObject({ kind: "TRANSACTION", title: "Dune" });
    expect(toWalletLine(group(50, minutes(1), 2), titles)).toEqual({
      kind: "LATE_FEES",
      borrowingId: hexId(50),
      title: "Dune",
      days: 15,
      totalCents: -300,
      lastAt: minutes(1).toISOString(),
    });
  });

  it("leaves the title null when the cause is not a borrowing", () => {
    expect(toWalletLine(transaction(1, minutes(1)), titles)).toMatchObject({ title: null });
  });
});
