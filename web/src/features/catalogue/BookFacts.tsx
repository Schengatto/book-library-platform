import type { ReactNode } from "react";
import { CopySquares } from "./CopySquares";
import type { ReferenceDetail } from "./references-api";

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{name}</dt>
      <dd>{children}</dd>
    </>
  );
}

export function BookFacts({ reference }: { reference: ReferenceDetail }) {
  return (
    <dl className="my-6 grid grid-cols-[7.5rem_1fr] gap-x-4 gap-y-2 text-sm">
      {reference.year === null ? null : (
        <Fact name="Published">
          <span className="font-mono tabular-nums">{reference.year}</span>
        </Fact>
      )}
      {reference.publisher === null ? null : <Fact name="Publisher">{reference.publisher}</Fact>}
      <Fact name="ISBN">
        <span className="font-mono">{reference.isbn}</span>
      </Fact>
      <Fact name="Availability">
        <span className="flex items-center gap-3">
          <CopySquares copies={reference.copies} freeCopies={reference.freeCopies} />
          <span className="tabular-nums">{`${String(reference.freeCopies)} of ${String(reference.copies)} copies free`}</span>
        </span>
      </Fact>
    </dl>
  );
}
