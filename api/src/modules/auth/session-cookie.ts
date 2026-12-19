import { serialize } from "cookie";
import { MAX_SESSION_AGE_MS } from "./session-lifetime";

export interface SessionCookie {
  name: "__Host-sid" | "sid";
  secure: boolean;
}

export function sessionCookie(appBaseUrl: string): SessionCookie {
  const secure = new URL(appBaseUrl).protocol === "https:";
  return { name: secure ? "__Host-sid" : "sid", secure };
}

function cookieHeader(appBaseUrl: string, value: string, maxAgeSeconds: number): string {
  const { name, secure } = sessionCookie(appBaseUrl);
  return serialize(name, value, { httpOnly: true, sameSite: "lax", path: "/", secure, maxAge: maxAgeSeconds });
}

export function sessionSetCookie(appBaseUrl: string, token: string): string {
  return cookieHeader(appBaseUrl, token, MAX_SESSION_AGE_MS / 1000);
}

export function sessionClearCookie(appBaseUrl: string): string {
  return cookieHeader(appBaseUrl, "", 0);
}
