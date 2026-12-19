const LOGIN_PATH = "/login";
const FALLBACK_PATH = "/";
const PARSING_BASE = "http://return-path.invalid";

export function safeReturnPath(raw: string | null): string {
  if (raw === null || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return FALLBACK_PATH;
  }
  const parsed = new URL(raw, PARSING_BASE);
  if (parsed.origin !== PARSING_BASE || parsed.pathname === LOGIN_PATH) {
    return FALLBACK_PATH;
  }
  return raw;
}
