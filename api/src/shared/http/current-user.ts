import { z } from "zod";
import { ROLES } from "#src/modules/auth/user-model";

export const currentUserSchema = z
  .strictObject({
    id: z.string(),
    email: z.string(),
    role: z.enum(ROLES),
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
