import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useNavigate } from "react-router";
import { endSession, logout, useMe } from "#src/api/auth";
import { secondaryButton, textButton } from "#src/components/ui-classes";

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
    <nav className="flex items-center gap-6">
      <Link to="/" className={textButton}>
        Catalogue
      </Link>
      {isLibrarian && (
        <Link to="/manage/references" className={textButton}>
          Manage references
        </Link>
      )}
      <button type="button" className={secondaryButton} onClick={() => void logOut().catch(() => undefined)}>
        Log out
      </button>
    </nav>
  );
}

export function Layout() {
  const me = useMe();
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="flex items-center justify-between border-b border-brand-100 bg-white px-6 py-3">
        <span className="text-xl font-extrabold tracking-tight text-ink">Book Library</span>
        {me.data && <Navigation isLibrarian={me.data.role === "LIBRARIAN"} />}
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
