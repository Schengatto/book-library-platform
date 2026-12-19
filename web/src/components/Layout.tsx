import { Link, Outlet } from "react-router";
import { useMe } from "#src/api/auth";
import { secondaryButton, textButton } from "#src/components/ui-classes";
import { useLogOut } from "./session-hooks";

function Navigation({ isLibrarian }: { isLibrarian: boolean }) {
  const logOut = useLogOut();

  return (
    <nav className="flex items-center gap-6">
      <Link to="/" className={textButton}>
        Catalogue
      </Link>
      {isLibrarian ? (
        <Link to="/manage/references" className={textButton}>
          Manage references
        </Link>
      ) : (
        <Link to="/account" className={textButton}>
          Account
        </Link>
      )}
      <button type="button" className={secondaryButton} onClick={logOut}>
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
