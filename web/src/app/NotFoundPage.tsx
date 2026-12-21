import { Link } from "react-router";
import { BookSpine } from "#src/components/BookSpine";
import { CLOTH_COLOURS } from "#src/components/book-spine-colour";
import { pageHeading, textButton } from "#src/components/ui-classes";

const SHELF_SPINES = [
  { isbn: "not-found-0", height: "h-16", tilt: "" },
  { isbn: "not-found-1", height: "h-[72px]", tilt: "" },
  { isbn: "not-found-2", height: "h-[58px]", tilt: "" },
  { isbn: "not-found-3", height: "h-[70px]", tilt: "ml-2.5 origin-bottom-left -rotate-[14deg]" },
];

export function NotFoundPage() {
  return (
    <section className="space-y-4">
      <div aria-hidden="true" className="flex w-max items-end gap-1 border-b-[3px] border-line-strong pb-1.5">
        {SHELF_SPINES.map(({ isbn, height, tilt }, index) => (
          <BookSpine
            key={isbn}
            isbn={isbn}
            colour={CLOTH_COLOURS[index]}
            className={`w-[18px] ${height} ${tilt}`}
          />
        ))}
      </div>
      <h1 className={pageHeading}>Not found</h1>
      <p className="text-ink-2">This page is not on the shelf.</p>
      <Link to="/" className={textButton}>
        Back to the catalogue
      </Link>
    </section>
  );
}
