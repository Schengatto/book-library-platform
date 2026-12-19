const EUROS_PATTERN = /^-?\d+\.\d{2}$/;

export function eurosToCents(euros: string): number {
  if (!EUROS_PATTERN.test(euros)) {
    throw new Error(`Amount must have two decimals: ${euros}`);
  }
  return Number(euros.replace(".", ""));
}
