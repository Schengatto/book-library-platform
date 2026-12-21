import {
  joinWaitlistOperation,
  leaveWaitlistOperation,
  placeHoldOperation,
  REFERENCE_NOT_FOUND,
} from "#src/modules/circulation/http/reference-operations";
import { defineOperation } from "#src/shared/http/route-set/operation";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { emptyBodySchema, emptyQuerySchema, objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";
import { referenceDetailSchema, referenceViewSchema } from "./reference-view";
import { createReferenceSchema, editReferenceSchema, MIN_YEAR, searchQuerySchema } from "./schemas";
import { latestPublicationsSchema, searchPageSchema } from "./search/search-types";

const YEAR_RULE = `The year, when given, goes from ${String(MIN_YEAR)} to the current year in Brussels; a later year answers VALIDATION_ERROR on the year field.`;

export const searchReferencesOperation = defineOperation({
  method: "get",
  path: "/",
  summary: "Search the catalogue",
  description:
    "Searches by title words, author words and a year range, one page at a time through the cursor. A search with no usable word and no year range, or one that takes too long, answers REFINE_SEARCH (422).",
  access: "signed-in",
  query: searchQuerySchema,
  success: { status: 200, description: "A page of references", schema: searchPageSchema },
  errorStatuses: [400, 422],
  businessCodes: ["REFINE_SEARCH"],
});

export const latestPublicationsOperation = defineOperation({
  method: "get",
  path: "/latest-publications",
  summary: "Latest publications",
  description:
    "Lists the 20 most recent publications, newest year first and then by title. References with an unknown year are left out. It is not a search: it takes no filter and has no next page.",
  access: "signed-in",
  query: emptyQuerySchema,
  success: { status: 200, description: "The latest publications", schema: latestPublicationsSchema },
  errorStatuses: [400],
});

export const getReferenceOperation = defineOperation({
  method: "get",
  path: "/:id",
  summary: "Read a reference",
  description: "Reads a reference with the borrowing and the waitlist entry of the signed-in user on it.",
  access: "signed-in",
  params: objectIdParamsSchema,
  notFoundMessage: REFERENCE_NOT_FOUND,
  success: { status: 200, description: "The reference with the viewer status", schema: referenceDetailSchema },
  errorStatuses: [404],
});

export const addReferenceOperation = defineOperation({
  method: "post",
  path: "/",
  summary: "Add a reference",
  description: `Adds a reference to the catalogue. ${YEAR_RULE}`,
  access: "librarian",
  body: createReferenceSchema,
  success: { status: 201, description: "The new reference", schema: referenceViewSchema },
  errorStatuses: [400, 409, 415],
  businessCodes: ["ISBN_TAKEN"],
});

export const editReferenceOperation = defineOperation({
  method: "patch",
  path: "/:id",
  summary: "Edit a reference",
  description: `Changes the given fields of a reference. ${YEAR_RULE}`,
  access: "librarian",
  params: objectIdParamsSchema,
  notFoundMessage: REFERENCE_NOT_FOUND,
  body: editReferenceSchema,
  success: { status: 200, description: "The edited reference", schema: referenceViewSchema },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["COPIES_BELOW_COMMITTED"],
});

export const deleteReferenceOperation = defineOperation({
  method: "delete",
  path: "/:id",
  summary: "Delete a reference",
  description: "Deletes a reference with no copy on hold or on loan and cancels its waitlist.",
  access: "librarian",
  params: objectIdParamsSchema,
  notFoundMessage: REFERENCE_NOT_FOUND,
  body: emptyBodySchema,
  success: { status: 204, description: "Reference deleted" },
  errorStatuses: [400, 404, 409, 415],
  businessCodes: ["REFERENCE_IN_USE"],
});

export const catalogueManifest: ModuleManifest = {
  basePath: "/api/v1/references",
  operations: [
    searchReferencesOperation,
    latestPublicationsOperation,
    getReferenceOperation,
    addReferenceOperation,
    editReferenceOperation,
    deleteReferenceOperation,
    placeHoldOperation,
    joinWaitlistOperation,
    leaveWaitlistOperation,
  ],
};
