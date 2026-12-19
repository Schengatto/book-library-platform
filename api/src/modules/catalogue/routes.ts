import { Router } from "express";
import type { Connection } from "mongoose";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { requireRole } from "#src/shared/http/require-role";
import { createCatalogueRepository } from "./repository";
import { searchQuerySchema } from "./schemas";
import { createCatalogueService } from "./service";
import type { CatalogueSearch } from "./search/search-types";

export interface CatalogueRouterDependencies {
  connection: Connection;
  businessClock: BusinessClock;
  catalogueSearch: CatalogueSearch;
}

export function createCatalogueRouter({ connection, catalogueSearch }: CatalogueRouterDependencies): Router {
  const router = Router();
  const service = createCatalogueService(createCatalogueRepository(connection), catalogueSearch);

  router.use(requireRole("MEMBER", "LIBRARIAN"));

  router.get("/", async (request, response) => {
    const query = searchQuerySchema.parse(request.query);
    response.json(await service.searchReferences(query));
  });

  router.get("/:id", async (request, response) => {
    response.json(await service.getReference(request.params.id));
  });

  return router;
}
