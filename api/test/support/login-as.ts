import { randomUUID } from "node:crypto";
import type { Express } from "express";
import type { Connection } from "mongoose";
import request from "supertest";
import { hashPassword } from "#src/modules/auth/password-hasher";
import { USER_MODEL, type Role } from "#src/modules/auth/user-model";

export const TEST_APP_BASE_URL = "http://localhost:8080";
export const TEST_PASSWORD = "correct horse battery staple";

export async function createUserWithPassword(
  connection: Connection,
  role: Role,
  email = `${randomUUID()}@library.test`,
): Promise<{ id: string; email: string }> {
  const user = await connection.model(USER_MODEL).create({
    role,
    email,
    passwordHash: await hashPassword(TEST_PASSWORD),
  });
  return { id: user._id.toString(), email };
}

export async function loginWithEmail(app: Express, email: string): Promise<string> {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .set("Origin", TEST_APP_BASE_URL)
    .set("Content-Type", "application/json")
    .send({ email, password: TEST_PASSWORD });
  const setCookie = response.headers["set-cookie"] as string[] | undefined;
  const cookiePair = setCookie?.[0]?.split(";")[0];
  if (response.status !== 200 || !cookiePair) {
    throw new Error(`Login failed with status ${String(response.status)}`);
  }
  return cookiePair;
}

export async function loginAs(app: Express, connection: Connection, role: Role): Promise<string> {
  const { email } = await createUserWithPassword(connection, role);
  return loginWithEmail(app, email);
}
