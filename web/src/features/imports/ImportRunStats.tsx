import type { ImportRun } from "./imports-api";

interface StatCardProps {
  label: string;
  value: number;
  lead?: boolean;
}

function StatCard({ label, value, lead = false }: StatCardProps) {
  const valueClass = lead ? "text-4xl text-brand-700" : "text-2xl text-ink";
  return (
    <div className="rounded-2xl border border-line bg-card px-5 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`font-medium tabular-nums ${valueClass}`}>{value}</dd>
    </div>
  );
}

export function ImportRunStats({ run }: { run: ImportRun }) {
  return (
    <dl className="grid grid-cols-2 gap-4 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
      <StatCard label="Inserted" value={run.inserted} lead />
      <StatCard label="Read" value={run.recordsRead} />
      <StatCard label="Existing" value={run.existing} />
      <StatCard label="Skipped" value={run.skipped} />
    </dl>
  );
}
