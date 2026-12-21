import type { ReactNode } from "react";
import { EmptyCell } from "#src/components/EmptyCell";
import { focusRing } from "#src/components/ui-classes";
import { anomalyLabel } from "./anomaly-labels";
import type { ImportAnomaly } from "./imports-api";

function textOrEmptyCell(text: string | null): ReactNode {
  return text === null || text === "" ? <EmptyCell /> : text;
}

function AnomalyRow({ anomaly }: { anomaly: ImportAnomaly }) {
  return (
    <tr className="border-b border-line">
      <td className="py-2 pr-4 tabular-nums">{anomaly.line}</td>
      <td className="py-2 pr-4 font-mono text-sm">{textOrEmptyCell(anomaly.rowId)}</td>
      <td className="py-2 pr-4 font-mono text-sm text-gray-600">{textOrEmptyCell(anomaly.isbn)}</td>
      <td className="py-2 text-gray-600">{textOrEmptyCell(anomaly.detail)}</td>
    </tr>
  );
}

export function AnomaliesTable({ kind, anomalies }: { kind: string; anomalies: ImportAnomaly[] }) {
  const label = `Anomalies of kind ${anomalyLabel(kind)}`;
  return (
    <div role="region" aria-label={label} tabIndex={0} className={`overflow-x-auto ${focusRing}`}>
      <table className="w-full text-left">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr className="border-b border-line-strong text-sm text-gray-600">
            <th className="py-2 pr-4">Line</th>
            <th className="py-2 pr-4">Row id</th>
            <th className="py-2 pr-4">ISBN</th>
            <th className="py-2">Detail</th>
          </tr>
        </thead>
        <tbody>
          {anomalies.map((anomaly) => (
            <AnomalyRow key={anomaly.id} anomaly={anomaly} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
