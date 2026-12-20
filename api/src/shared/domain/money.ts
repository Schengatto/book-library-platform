export function assertCents(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Amount must be a safe integer number of cents, received ${String(value)}`);
  }
  return value;
}

export function sumCents(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + assertCents(amount), 0);
}

export function minCents(first: number, second: number): number {
  return Math.min(assertCents(first), assertCents(second));
}
