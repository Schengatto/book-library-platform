import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Not found</h1>
      <p className="text-gray-600">This page does not exist.</p>
      <Link to="/" className="text-blue-700 underline">
        Back to the catalogue
      </Link>
    </section>
  );
}
