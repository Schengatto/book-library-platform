import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useNavigate } from "react-router";
import { endSession, logout, useMe } from "#src/api/auth";

function Navigation({ isLibrarian }: { isLibrarian: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function logOut(): Promise<void> {
    try {
      await logout();
    } finally {
      void navigate("/login", { replace: true });
      endSession(queryClient);
    }
  }

  return (
    <nav className="flex items-center gap-4">
      <Link to="/">Catalogue</Link>
      {isLibrarian && <Link to="/manage/references">Manage references</Link>}
      <button type="button" className="underline" onClick={() => void logOut().catch(() => undefined)}>
        Log out
      </button>
    </nav>
  );
}

export function Layout() {
  const me = useMe();
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
        <span className="text-lg font-semibold">Book Library</span>
        {me.data && <Navigation isLibrarian={me.data.role === "LIBRARIAN"} />}
      </header>
      <main className="mx-auto max-w-4xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
