import assert from "node:assert/strict";
import type { LibraryWorld } from "./world";

export function memberIdOf(world: LibraryWorld, name: string): string {
  const memberId = world.namedMemberIds.get(name);
  assert.ok(memberId, `Unknown member ${name}`);
  return memberId;
}
