import { Router, type Request } from "express";
import type { Connection } from "mongoose";
import { brusselsYear } from "#src/shared/brussels-time";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { AppError } from "#src/shared/errors/app-error";
import { requireRole } from "#src/shared/http/require-role";
import { createCatalogueRepository } from "./repository";
import { buildCreateReferenceSchema, buildEditReferenceSchema, searchQuerySchema } from "./schemas";
import type { ReferenceWaitlist } from "./reference-waitlist";
import { createCatalogueService } from "./service";
import type { CatalogueSearch } from "./search/search-types";
import type { ViewerStatusLookup } from "./viewer-status";

export interface CatalogueRouterDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  catalogueSearch: CatalogueSearch;
  viewerStatusLookup: ViewerStatusLookup;
  referenceWaitlist: ReferenceWaitlist;
}

export function createCatalogueRouter({
  connection,
  businessClock,
  catalogueSearch,
  viewerStatusLookup,
  referenceWaitlist,
}: CatalogueRouterDependencies): Router {
  const router = Router();
  const service = createCatalogueService({
    repository: createCatalogueRepository(connection),
    catalogueSearch,
    viewerStatusLookup,
    referenceWaitlist,
  });
  const currentYear = () => brusselsYear(businessClock.now());

  router.use(requireRole("MEMBER", "LIBRARIAN"));

  router.get("/", async (request, response) => {
    const query = searchQuerySchema.parse(request.query);
    response.json(await service.searchReferences(query));
  });

  router.get("/:id", async (request, response) => {
    if (!request.currentUser) {
      throw new AppError("UNAUTHENTICATED", 401, "Authentication required");
    }
    response.json(await service.getReference(request.params.id, request.currentUser));
  });

  router.post("/", requireRole("LIBRARIAN"), async (request, response) => {
    const input = buildCreateReferenceSchema(currentYear()).parse(request.body);
    response.status(201).json(await service.addReference(input));
  });

  router.patch("/:id", requireRole("LIBRARIAN"), async (request: Request<{ id: string }>, response) => {
    const changes = buildEditReferenceSchema(currentYear()).parse(request.body);
    response.json(await service.editReference(request.params.id, changes));
  });

  router.delete("/:id", requireRole("LIBRARIAN"), async (request: Request<{ id: string }>, response) => {
    await service.deleteReference(request.params.id);
    response.status(204).end();
  });

  return router;
}
