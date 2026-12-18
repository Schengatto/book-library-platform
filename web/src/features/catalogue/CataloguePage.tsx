import { useHealth } from "../../api/health";

function ApiStatus() {
  const health = useHealth();
  if (health.isPending) {
    return <p className="text-gray-500">Checking API</p>;
  }
  if (health.isError) {
    return <p className="text-red-700">API unavailable</p>;
  }
  return <p className="text-green-700">API online</p>;
}

export function CataloguePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Catalogue</h1>
      <ApiStatus />
    </section>
  );
}
