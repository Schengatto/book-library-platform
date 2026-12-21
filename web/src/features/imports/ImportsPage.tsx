import { pageHeading, sectionHeading } from "#src/components/ui-classes";
import { ImportRunsTable } from "./ImportRunsTable";
import { useImportRuns } from "./imports-api";
import { ImportUploadForm } from "./ImportUploadForm";
import { PagedResult } from "./PagedResult";

export function ImportsPage() {
  const runs = useImportRuns();

  return (
    <section className="space-y-6">
      <h1 className={pageHeading}>Imports</h1>
      <ImportUploadForm />
      <h2 className={sectionHeading}>Recent runs</h2>
      <PagedResult query={runs} emptyText="No import run recorded yet">
        {(items) => <ImportRunsTable runs={items} />}
      </PagedResult>
    </section>
  );
}
