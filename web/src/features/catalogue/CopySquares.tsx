const MAX_SQUARES = 20;

interface CopySquaresProps {
  copies: number;
  freeCopies: number;
}

export function CopySquares({ copies, freeCopies }: CopySquaresProps) {
  const squareCount = Math.min(copies, MAX_SQUARES);
  const hiddenCount = copies - squareCount;
  return (
    <span aria-hidden="true" className="flex flex-wrap items-center gap-1">
      {Array.from({ length: squareCount }, (_, index) => (
        <i
          key={index}
          data-copy={index < freeCopies ? "free" : "out"}
          className={`h-4 w-2.5 rounded-sm ${index < freeCopies ? "bg-brand-600" : "border border-line-strong bg-raised"}`}
        />
      ))}
      {hiddenCount > 0 && <span className="pl-1 text-sm text-ink-2 tabular-nums">+{hiddenCount}</span>}
    </span>
  );
}
