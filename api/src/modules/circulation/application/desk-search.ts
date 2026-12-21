import type { Connection } from "mongoose";
import { z } from "zod";
import type { StoredBorrowing } from "#src/modules/circulation/infrastructure/borrowing-model";
import { createDeskRepository, type DeskRepository } from "#src/modules/circulation/infrastructure/desk-repository";
import { createMemberBorrowingRepository } from "#src/modules/circulation/infrastructure/member-borrowing-repository";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { deskRowSchema, toDeskRows } from "./desk-row";

export interface DeskSearchDependencies {
  connection: Connection;
  businessClock: BusinessClock;
}

export type DeskSearchQuery = { email: string } | { isbn: string };

export const deskSearchResultSchema = z
  .strictObject({ holds: z.array(deskRowSchema), loans: z.array(deskRowSchema) })
  .meta({ id: "DeskSearchResult" });

export type DeskSearchResult = z.infer<typeof deskSearchResultSchema>;

export type DeskSearch = (query: DeskSearchQuery) => Promise<DeskSearchResult>;

export function createDeskSearch({ connection, businessClock }: DeskSearchDependencies): DeskSearch {
  const desk: DeskRepository = createDeskRepository(connection);
  const memberBorrowings = createMemberBorrowingRepository(connection);

  const findOpenBorrowings = async (query: DeskSearchQuery): Promise<StoredBorrowing[]> => {
    if ("email" in query) {
      const memberId = await desk.findUserIdByEmail(query.email);
      return memberId ? memberBorrowings.findActive(memberId) : [];
    }
    const referenceId = await desk.findReferenceIdByIsbn(query.isbn);
    return referenceId ? desk.findOpenOfReference(referenceId) : [];
  };

  return async (query) => {
    const now = businessClock.now();
    const rows = await toDeskRows(desk, await findOpenBorrowings(query), now);
    return {
      holds: rows.filter(({ status }) => status === "HELD" || status === "EXPIRED"),
      loans: rows.filter(({ status }) => status === "ON_LOAN"),
    };
  };
}
