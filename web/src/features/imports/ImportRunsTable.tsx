import { Link } from "react-router";
import { formatBrusselsDateTime } from "#src/components/format-date";
import { focusRing, textButton } from "#src/components/ui-classes";
import { ImportStatusBadge } from "./ImportStatusBadge";
import { countAnomalies, type ImportRun } from "./imports-api";

function ImportRunRow({ run }: { run: ImportRun }) {
  return (
    <tr className="border-b border-line">
      <td className="py-2 pr-4 text-gray-600">{formatBrusselsDateTime(run.startedAt)}</td>
      <td className="py-2 pr-4">{run.source}</td>
      <td className="py-2 pr-4">
        <ImportStatusBadge status={run.status} />
      </td>
      <td className="py-2 pr-4 text-right tabular-nums">{run.recordsRead}</td>
      <td className="py-2 pr-4 text-right tabular-nums">{run.inserted}</td>
      <td className="py-2 pr-4 text-right tabular-nums">{run.existing}</td>
      <td className="py-2 pr-4 text-right tabular-nums">{run.skipped}</td>
      <td className="py-2 pr-4 text-right tabular-nums">{countAnomalies(run)}</td>
      <td className="py-2">
        <Link to={`/imports/${run.id}`} className={textButton}>
          Open
        </Link>
      </td>
    </tr>
  );
}

export function ImportRunsTable({ runs }: { runs: ImportRun[] }) {
  return (
    <div role="region" aria-label="Import runs" tabIndex={0} className={`overflow-x-auto ${focusRing}`}>
      <table className="w-full text-left">
        <caption className="sr-only">Import runs</caption>
        <thead>
          <tr className="border-b border-line-strong text-sm text-gray-600">
            <th className="py-2 pr-4">Started</th>
            <th className="py-2 pr-4">Source</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2 pr-4 text-right">Read</th>
            <th className="py-2 pr-4 text-right">Inserted</th>
            <th className="py-2 pr-4 text-right">Existing</th>
            <th className="py-2 pr-4 text-right">Skipped</th>
            <th className="py-2 pr-4 text-right">Anomalies</th>
            <th className="py-2">
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <ImportRunRow key={run.id} run={run} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
