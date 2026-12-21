import type { Connection } from "mongoose";
import type { BusinessClock } from "#src/shared/clock/business-clock";
import { createRouteSet, type RouteSet } from "#src/shared/http/route-set/route-set";
import {
  addReferenceOperation,
  deleteReferenceOperation,
  editReferenceOperation,
  getReferenceOperation,
  latestPublicationsOperation,
  searchReferencesOperation,
} from "./operations";
import { createCatalogueRepository } from "./repository";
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
}: CatalogueRouterDependencies): RouteSet {
  const routes = createRouteSet();
  const service = createCatalogueService({
    repository: createCatalogueRepository(connection),
    catalogueSearch,
    viewerStatusLookup,
    referenceWaitlist,
    businessClock,
  });

  routes.route(searchReferencesOperation, async ({ query }, _request, response) => {
    response.json(await service.searchReferences(query));
  });

  routes.route(latestPublicationsOperation, async (_input, _request, response) => {
    response.json(await service.latestPublications());
  });

  routes.route(getReferenceOperation, async ({ params, currentUser }, _request, response) => {
    response.json(await service.getReference(params.id, currentUser));
  });

  routes.route(addReferenceOperation, async ({ body }, _request, response) => {
    response.status(201).json(await service.addReference(body));
  });

  routes.route(editReferenceOperation, async ({ params, body }, _request, response) => {
    response.json(await service.editReference(params.id, body));
  });

  routes.route(deleteReferenceOperation, async ({ params }, _request, response) => {
    await service.deleteReference(params.id);
    response.status(204).end();
  });

  return routes;
}
