import type { Role } from "#src/modules/auth/user-model";

export interface CurrentUser {
  id: string;
  email: string;
  role: Role;
  balanceCents: number;
  commitments: number;
}

declare module "express-serve-static-core" {
  interface Request {
    currentUser?: CurrentUser;
  }
}
