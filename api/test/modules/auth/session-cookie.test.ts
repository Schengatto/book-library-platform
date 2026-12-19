import { sessionClearCookie, sessionCookie, sessionSetCookie } from "#src/modules/auth/session-cookie";

describe("sessionCookie", () => {
  it("uses the host-locked name with Secure on https", () => {
    expect(sessionCookie("https://library.example")).toEqual({ name: "__Host-sid", secure: true });
  });

  it("uses a plain name without Secure on http", () => {
    expect(sessionCookie("http://localhost:8080")).toEqual({ name: "sid", secure: false });
  });
});

describe("session cookie headers", () => {
  it("sets an HttpOnly, SameSite=Lax cookie on the whole site for 30 days", () => {
    const header = sessionSetCookie("http://localhost:8080", "abc");

    expect(header).toBe("sid=abc; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax");
  });

  it("adds Secure on https, with no Domain attribute", () => {
    const header = sessionSetCookie("https://library.example", "abc");

    expect(header).toContain("__Host-sid=abc");
    expect(header).toContain("; Secure");
    expect(header).toContain("Path=/");
    expect(header).not.toContain("Domain");
  });

  it("clears the cookie with a zero max age", () => {
    expect(sessionClearCookie("http://localhost:8080")).toBe("sid=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax");
  });
});
