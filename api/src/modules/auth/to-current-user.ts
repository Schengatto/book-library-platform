import type { CurrentUser } from "#src/shared/http/current-user";
import type { StoredUser } from "./repository";

export function toCurrentUser(user: StoredUser): CurrentUser {
  return {
    id: user._id.toString(),
    email: user.email ?? "",
    role: user.role,
    balanceCents: user.balanceCents,
    commitments: user.commitments,
  };
}
