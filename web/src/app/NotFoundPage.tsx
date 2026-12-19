import { Link } from "react-router";
import { pageHeading, textButton } from "#src/components/ui-classes";

export function NotFoundPage() {
  return (
    <section className="space-y-4">
      <h1 className={pageHeading}>Not found</h1>
      <p className="text-gray-600">This page does not exist.</p>
      <Link to="/" className={textButton}>
        Back to the catalogue
      </Link>
    </section>
  );
}
