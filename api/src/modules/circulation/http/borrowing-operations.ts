import { borrowingHistoryPageSchema } from "#src/modules/circulation/application/borrowing-history";
import { deskSearchResultSchema } from "#src/modules/circulation/application/desk-search";
import { memberBorrowingsSchema } from "#src/modules/circulation/application/member-borrowings";
import { borrowingViewSchema } from "#src/modules/circulation/infrastructure/borrowing-view";
import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { emptyBodySchema, objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";
import { deskSearchQuerySchema, historyQuerySchema, memberBorrowingsQuerySchema } from "./borrowing-schemas";

const NO_ACTIVE_HOLD = "No active hold";
const NO_ACTIVE_LOAN = "No active loan";

export const listMemberBorrowingsOperation = defineOperation({
  method: "get",
  path: "/me/borrowings",
  summary: "List my borrowings",
  description:
    "Answers the holds, loans and waitlist entries of the signed-in member, with one page of past borrowings through the cursor.",
  access: "member",
  query: memberBorrowingsQuerySchema,
  success: { status: 200, description: "The member's borrowings", schema: memberBorrowingsSchema },
  errorStatuses: [400],
});

export const cancelHoldOperation = defineOperation({
  method: "post",
  path: "/borrowings/:id/cancel",
  summary: "Cancel my hold",
  description: "Cancels an active hold of the signed-in member and frees the copy.",
  access: "member",
  params: objectIdParamsSchema,
  notFoundMessage: NO_ACTIVE_HOLD,
  body: emptyBodySchema,
  success: { status: 200, description: "The cancelled borrowing", schema: borrowingViewSchema },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["HOLD_EXPIRED"],
});

export const deskSearchOperation = defineOperation({
  method: "get",
  path: "/desk/borrowings",
  summary: "Find open borrowings at the desk",
  description: "Finds the open holds and loans of a member by email, or of a reference by ISBN. Exactly one of the two is given.",
  access: "librarian",
  query: deskSearchQuerySchema,
  success: { status: 200, description: "The open holds and loans found", schema: deskSearchResultSchema },
  errorStatuses: [400],
});

export const borrowingHistoryOperation = defineOperation({
  method: "get",
  path: "/borrowings",
  summary: "Browse the borrowing history",
  description: "Lists borrowings filtered by member email, ISBN and status, one page at a time through the cursor.",
  access: "librarian",
  query: historyQuerySchema,
  success: { status: 200, description: "A page of borrowings", schema: borrowingHistoryPageSchema },
  errorStatuses: [400],
});

export const confirmPickupOperation = defineOperation({
  method: "post",
  path: "/borrowings/:id/pickup",
  summary: "Confirm a pickup",
  description: "Turns an active hold into a loan when the member collects the copy at the desk.",
  access: "librarian",
  params: objectIdParamsSchema,
  notFoundMessage: NO_ACTIVE_HOLD,
  body: emptyBodySchema,
  success: { status: 200, description: "The new loan", schema: borrowingViewSchema },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["HOLD_EXPIRED"],
});

export const recordReturnOperation = defineOperation({
  method: "post",
  path: "/borrowings/:id/return",
  summary: "Record a return",
  description: "Closes an active loan when the copy comes back to the desk.",
  access: "librarian",
  params: objectIdParamsSchema,
  notFoundMessage: NO_ACTIVE_LOAN,
  body: emptyBodySchema,
  success: { status: 200, description: "The returned borrowing", schema: borrowingViewSchema },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["LOAN_PURCHASED"],
});

export const borrowingsManifest: ModuleManifest = {
  basePath: "/api/v1",
  operations: [
    listMemberBorrowingsOperation,
    cancelHoldOperation,
    deskSearchOperation,
    borrowingHistoryOperation,
    confirmPickupOperation,
    recordReturnOperation,
  ],
};
