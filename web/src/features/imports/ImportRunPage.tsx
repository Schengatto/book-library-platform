import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { formatBrusselsDateTime } from "#src/components/format-date";
import { formErrorMessage } from "#src/components/form-error-message";
import { pageHeading, textButton } from "#src/components/ui-classes";
import { KindAnomalies, KindButtons } from "./AnomalyKinds";
import { ImportStatusBadge } from "./ImportStatusBadge";
import { useImportRun, type ImportRun } from "./imports-api";
import type { UploadedRunState } from "./ImportUploadForm";

function Counter({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="text-xl font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function RunSummary({ run }: { run: ImportRun }) {
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-3 text-gray-600">
        <ImportStatusBadge status={run.status} />
        <span>Started {formatBrusselsDateTime(run.startedAt)}</span>
        {run.finishedAt === null ? null : <span>Finished {formatBrusselsDateTime(run.finishedAt)}</span>}
        <span>Source {run.source}</span>
      </p>
      <dl className="flex flex-wrap gap-8">
        <Counter label="Read" value={run.recordsRead} />
        <Counter label="Inserted" value={run.inserted} />
        <Counter label="Existing" value={run.existing} />
        <Counter label="Skipped" value={run.skipped} />
      </dl>
    </div>
  );
}

function RunAnomalies({ run }: { run: ImportRun }) {
  const kinds = Object.keys(run.anomaliesByKind);
  const [pickedKind, setPickedKind] = useState<string | null>(null);
  const selectedKind = pickedKind !== null && kinds.includes(pickedKind) ? pickedKind : kinds[0];

  if (selectedKind === undefined) {
    return <p className="text-gray-600">No anomaly recorded for this run</p>;
  }
  return (
    <div className="space-y-4">
      <KindButtons counts={run.anomaliesByKind} selectedKind={selectedKind} onSelect={setPickedKind} />
      <KindAnomalies run={run} kind={selectedKind} />
    </div>
  );
}

export function ImportRunPage() {
  const { runId = "" } = useParams();
  const awaitingWorker = (useLocation().state as UploadedRunState | null)?.justUploaded === true;
  const run = useImportRun(runId, awaitingWorker);
  const waitingForWorker = awaitingWorker && run.error?.status === 404;

  return (
    <section className="space-y-6">
      <Link to="/imports" className={textButton}>
        All imports
      </Link>
      <h1 className={pageHeading}>Import run</h1>
      {waitingForWorker ? (
        <p role="status" className="text-gray-600">
          Waiting for the worker to start this import
        </p>
      ) : null}
      {run.isError && !waitingForWorker ? (
        <p role="alert" className="text-red-700">
          {formErrorMessage(run.error)}
        </p>
      ) : null}
      {run.data ? (
        <>
          <RunSummary run={run.data} />
          <RunAnomalies run={run.data} />
        </>
      ) : null}
      {run.isPending ? (
        <p role="status" className="text-gray-500">
          Loading
        </p>
      ) : null}
    </section>
  );
}
