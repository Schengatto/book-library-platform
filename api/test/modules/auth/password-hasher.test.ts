import { hashPassword, verifyPassword } from "#src/modules/auth/password-hasher";

describe("password hasher", () => {
  it("verifies the password it hashed", async () => {
    expect(await verifyPassword("s3cret", await hashPassword("s3cret"))).toBe(true);
  });

  it("rejects a different password", async () => {
    expect(await verifyPassword("wrong", await hashPassword("s3cret"))).toBe(false);
  });

  it("writes an argon2id PHC string with the OWASP parameters", async () => {
    expect(await hashPassword("s3cret")).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("s3cret")).not.toBe(await hashPassword("s3cret"));
  });

  it("rejects a malformed hash", async () => {
    expect(await verifyPassword("s3cret", "plain-text")).toBe(false);
    expect(await verifyPassword("s3cret", "$argon2id$v=19$m=19456,t=2,p=1$onlysalt")).toBe(false);
  });
});
