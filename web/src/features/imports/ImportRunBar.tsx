import type { ImportRun } from "./imports-api";

interface BarSegment {
  label: string;
  count: number;
  colourClass: string;
}

function barSegments(run: ImportRun): BarSegment[] {
  return [
    { label: "Inserted", count: run.inserted, colourClass: "bg-brand-600" },
    { label: "Existing", count: run.existing, colourClass: "bg-gray-400" },
    { label: "Skipped", count: run.skipped, colourClass: "bg-ochre" },
  ];
}

function segmentWidth(count: number, total: number): string {
  return `${String((count / total) * 100)}%`;
}

export function ImportRunBar({ run }: { run: ImportRun }) {
  const segments = barSegments(run);
  const total = run.inserted + run.existing + run.skipped;
  const drawnSegments = total === 0 ? [] : segments.filter((segment) => segment.count > 0);

  return (
    <div className="space-y-2">
      <div aria-hidden="true" data-testid="import-run-bar" className="flex h-2.5 overflow-hidden rounded-[5px] bg-raised">
        {drawnSegments.map((segment) => (
          <span
            key={segment.label}
            data-testid={`import-run-bar-${segment.label.toLowerCase()}`}
            className={`min-w-[3px] ${segment.colourClass}`}
            style={{ width: segmentWidth(segment.count, total) }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-5 text-sm text-ink-2">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`inline-block size-2.5 rounded-sm ${segment.colourClass}`} />
            {segment.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
