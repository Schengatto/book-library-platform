import { pageHeading } from "#src/components/ui-classes";
import { ReferenceSearch } from "./ReferenceSearch";

export function CataloguePage() {
  return (
    <section className="space-y-4">
      <h1 className={pageHeading}>Catalogue</h1>
      <ReferenceSearch />
    </section>
  );
}
