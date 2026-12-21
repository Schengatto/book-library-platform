import { waitlistEntryViewSchema } from "#src/modules/circulation/application/waitlist-queries";
import { borrowingViewSchema } from "#src/modules/circulation/infrastructure/borrowing-view";
import { defineOperation } from "#src/shared/http/route-set/operation";
import { emptyBodySchema, emptyQuerySchema, objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";

export const REFERENCE_NOT_FOUND = "Reference not found";

export const placeHoldOperation = defineOperation({
  method: "post",
  path: "/:id/holds",
  summary: "Place a hold",
  description: "Holds a free copy of the reference for the signed-in member and charges the hold fee.",
  access: "member",
  params: objectIdParamsSchema,
  notFoundMessage: REFERENCE_NOT_FOUND,
  body: emptyBodySchema,
  success: { status: 201, description: "The new hold", schema: borrowingViewSchema },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["LIMIT_REACHED", "BALANCE_TOO_LOW", "NO_COPY_AVAILABLE", "ALREADY_HAS_REFERENCE"],
});

export const joinWaitlistOperation = defineOperation({
  method: "post",
  path: "/:id/waitlist",
  summary: "Join the waitlist",
  description: "Puts the signed-in member on the waitlist of a reference with no free copy.",
  access: "member",
  params: objectIdParamsSchema,
  notFoundMessage: REFERENCE_NOT_FOUND,
  query: emptyQuerySchema,
  body: emptyBodySchema,
  success: { status: 201, description: "The waitlist entry with its position", schema: waitlistEntryViewSchema },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["COPY_AVAILABLE", "ALREADY_HAS_REFERENCE", "ALREADY_WAITING"],
});

export const leaveWaitlistOperation = defineOperation({
  method: "delete",
  path: "/:id/waitlist",
  summary: "Leave the waitlist",
  description: "Takes the signed-in member off the waitlist of a reference. Leaving a waitlist the member is not on changes nothing.",
  access: "member",
  params: objectIdParamsSchema,
  notFoundMessage: REFERENCE_NOT_FOUND,
  query: emptyQuerySchema,
  body: emptyBodySchema,
  success: { status: 204, description: "Off the waitlist" },
  errorStatuses: [400, 404, 415],
});
