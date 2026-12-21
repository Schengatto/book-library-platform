import { z } from "zod";

export const currentUserSchema = z
  .strictObject({
    id: z.string(),
    email: z.string(),
    role: z.enum(["MEMBER", "LIBRARIAN"]),
    balanceCents: z.int(),
    commitments: z.int(),
  })
  .meta({ id: "CurrentUser" });

export type CurrentUser = z.infer<typeof currentUserSchema>;

declare module "express-serve-static-core" {
  interface Request {
    currentUser?: CurrentUser;
  }
}
