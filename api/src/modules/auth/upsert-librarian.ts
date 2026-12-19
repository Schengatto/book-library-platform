import type { Connection } from "mongoose";
import { hashPassword } from "./password-hasher";
import { USER_MODEL, type UserRecord } from "./user-model";

export interface LibrarianCredentials {
  email: string;
  password: string;
}

export async function upsertLibrarian(connection: Connection, credentials: LibrarianCredentials, now: Date): Promise<void> {
  const email = credentials.email.trim().toLowerCase();
  const librarian: UserRecord = {
    role: "LIBRARIAN",
    email,
    passwordHash: await hashPassword(credentials.password),
    balanceCents: 0,
    commitments: 0,
    deletedAt: null,
    createdAt: now,
  };
  await connection.model(USER_MODEL).updateOne({ email }, { $setOnInsert: librarian }, { upsert: true, timestamps: false });
}
