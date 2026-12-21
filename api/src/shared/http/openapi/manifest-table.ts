import { accountsManifest } from "#src/modules/accounts/operations";
import { authManifest } from "#src/modules/auth/operations";
import { catalogueManifest } from "#src/modules/catalogue/operations";
import { borrowingsManifest } from "#src/modules/circulation/http/borrowing-operations";
import { devClockManifest } from "#src/modules/dev/operations";
import { apiDocsBasePath } from "#src/modules/docs/operations";
import { importsManifest } from "#src/modules/imports/operations";
import {
  mockProviderManifest,
  paymentCallbackManifest,
  walletManifest,
} from "#src/modules/wallet/http/wallet-operations";
import { healthManifest } from "#src/shared/http/health-operations";
import type { ModuleManifest } from "#src/shared/http/route-set/route-set";
import { openApiDocumentBasePath } from "./openapi-routes";

export const undocumentedBasePaths: readonly string[] = [openApiDocumentBasePath, apiDocsBasePath];

const documentedManifests: readonly ModuleManifest[] = [
  { ...healthManifest, tag: "health" },
  { ...authManifest, tag: "auth" },
  { ...accountsManifest, tag: "accounts" },
  { ...catalogueManifest, tag: "catalogue" },
  { ...borrowingsManifest, tag: "circulation" },
  { ...importsManifest, tag: "imports" },
  { ...walletManifest, tag: "wallet" },
  { ...mockProviderManifest, tag: "wallet" },
  { ...paymentCallbackManifest, tag: "wallet" },
];

const timeTravelManifests: readonly ModuleManifest[] = [{ ...devClockManifest, tag: "dev" }];

export function apiManifests({ featureTimeTravel }: { featureTimeTravel: boolean }): ModuleManifest[] {
  return featureTimeTravel ? [...documentedManifests, ...timeTravelManifests] : [...documentedManifests];
}
