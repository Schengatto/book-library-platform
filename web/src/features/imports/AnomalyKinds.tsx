import { AnomaliesTable } from "./AnomaliesTable";
import { useImportAnomalies, type ImportRun } from "./imports-api";
import { PagedResult } from "./PagedResult";

interface KindButtonsProps {
  counts: Record<string, number>;
  selectedKind: string;
  onSelect: (kind: string) => void;
}

const kindButton = (selected: boolean) =>
  `rounded-full border px-3 py-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
    selected ? "border-brand-600 bg-brand-50 text-brand-700" : "border-gray-400 bg-card text-ink hover:bg-raised"
  }`;

export function KindButtons({ counts, selectedKind, onSelect }: KindButtonsProps) {
  return (
    <div role="group" aria-label="Anomaly kinds" className="flex flex-wrap gap-2">
      {Object.entries(counts).map(([kind, count]) => (
        <button
          key={kind}
          type="button"
          aria-pressed={kind === selectedKind}
          className={kindButton(kind === selectedKind)}
          onClick={() => {
            onSelect(kind);
          }}
        >
          {kind} <span className="tabular-nums">{count}</span>
        </button>
      ))}
    </div>
  );
}

export function KindAnomalies({ run, kind }: { run: ImportRun; kind: string }) {
  const anomalies = useImportAnomalies(run, kind);

  return (
    <PagedResult query={anomalies} emptyText="No anomaly of this kind">
      {(items) => <AnomaliesTable kind={kind} anomalies={items} />}
    </PagedResult>
  );
}
