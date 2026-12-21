export function EmptyCell() {
  return (
    <>
      <span aria-hidden="true" className="text-muted">
        -
      </span>
      <span className="sr-only">none</span>
    </>
  );
}
