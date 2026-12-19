import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveArgon2 = promisify(argon2);

// argon2id cost of the OWASP password storage guidance: 19 MiB, 2 passes, 1 lane.
const MEMORY_KIBIBYTES = 19456;
const PASSES = 2;
const PARALLELISM = 1;
const TAG_LENGTH = 32;
const SALT_LENGTH = 16;
// Head of the stored hash in PHC string format, followed by salt and tag.
const PHC_PREFIX = `$argon2id$v=19$m=${String(MEMORY_KIBIBYTES)},t=${String(PASSES)},p=${String(PARALLELISM)}$`;

function deriveTag(plain: string, salt: Buffer): Promise<Buffer> {
  return deriveArgon2("argon2id", {
    message: plain,
    nonce: salt,
    parallelism: PARALLELISM,
    tagLength: TAG_LENGTH,
    memory: MEMORY_KIBIBYTES,
    passes: PASSES,
  });
}

function encodeBase64(bytes: Buffer): string {
  return bytes.toString("base64").replace(/=+$/, "");
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const tag = await deriveTag(plain, salt);
  return `${PHC_PREFIX}${encodeBase64(salt)}$${encodeBase64(tag)}`;
}

export async function verifyPassword(plain: string, phc: string): Promise<boolean> {
  if (!phc.startsWith(PHC_PREFIX)) {
    return false;
  }
  const [encodedSalt, encodedTag, ...extra] = phc.slice(PHC_PREFIX.length).split("$");
  if (encodedSalt === undefined || encodedTag === undefined || extra.length > 0) {
    return false;
  }
  const expectedTag = Buffer.from(encodedTag, "base64");
  const actualTag = await deriveTag(plain, Buffer.from(encodedSalt, "base64"));
  return expectedTag.length === actualTag.length && timingSafeEqual(expectedTag, actualTag);
}
