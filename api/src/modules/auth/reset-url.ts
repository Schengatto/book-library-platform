export function buildResetUrl(appBaseUrl: string, token: string): string {
  return `${appBaseUrl.replace(/\/+$/, "")}/reset-password#token=${token}`;
}
