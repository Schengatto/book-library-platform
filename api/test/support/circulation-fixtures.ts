import type { Connection } from "mongoose";
import { hashPassword } from "#src/modules/auth/password-hasher";
import { USER_MODEL } from "#src/modules/auth/user-model";
import { REFERENCE_MODEL } from "#src/modules/catalogue/reference-model";
import { deriveSearchFields } from "#src/modules/catalogue/search-fields";
import { fundMember } from "./fund-member";
import { TEST_PASSWORD } from "./login-as";

export const FIXTURE_NOW = new Date("2027-03-01T10:00:00Z");

export interface MemberFixture {
  balanceCents?: number;
  commitments?: number;
  email?: string;
  loginable?: boolean;
}

export interface ReferenceFixture {
  title?: string;
  author?: string;
  copies?: number;
  committed?: number;
}

let fixtureCounter = 0;

function nextFixtureNumber(): number {
  fixtureCounter += 1;
  return fixtureCounter;
}

export async function createMemberFixture(
  connection: Connection,
  { balanceCents = 1000, commitments = 0, email, loginable = false }: MemberFixture = {},
): Promise<string> {
  const member = await connection.model(USER_MODEL).create({
    role: "MEMBER",
    email: email ?? `member-${String(nextFixtureNumber())}@library.test`,
    passwordHash: loginable ? await hashPassword(TEST_PASSWORD) : null,
    commitments,
    balanceCents: 0,
  });
  await fundMember(connection, member.id as string, balanceCents, FIXTURE_NOW);
  return member.id as string;
}

export async function createReferenceFixture(
  connection: Connection,
  { title = "Dune", author = "Frank Herbert", copies = 1, committed = 0 }: ReferenceFixture = {},
): Promise<string> {
  const isbn = String(nextFixtureNumber()).padStart(10, "0");
  const reference = await connection
    .model(REFERENCE_MODEL)
    .create({ isbn, title, author, copies, committed, ...deriveSearchFields({ isbn, title, author }) });
  return reference.id as string;
}
