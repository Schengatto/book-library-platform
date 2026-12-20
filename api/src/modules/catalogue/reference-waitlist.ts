import type { ClientSession } from "mongoose";

export interface ReferenceWaitlist {
  runInTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T>;
  serveFreeCopies(session: ClientSession, referenceId: string): Promise<number>;
  cancelWaitlist(session: ClientSession, referenceId: string): Promise<number>;
}
