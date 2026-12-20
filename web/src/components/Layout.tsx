import { Link, Outlet } from "react-router";
import { useMe, type CurrentUser } from "#src/api/auth";
import { formatEuros } from "#src/components/format-euros";
import { secondaryButton, textButton } from "#src/components/ui-classes";
import { useLogOut } from "./session-hooks";

function MemberLinks({ balanceCents }: { balanceCents: number }) {
  return (
    <>
      <Link to="/me/loans" className={textButton}>
        My loans
      </Link>
      <Link to="/wallet" className={textButton}>
        Wallet
      </Link>
      <span className="font-semibold text-gray-700">Balance {formatEuros(balanceCents)}</span>
      <Link to="/account" className={textButton}>
        Account
      </Link>
    </>
  );
}

function LibrarianLinks() {
  return (
    <>
      <Link to="/manage/references" className={textButton}>
        Manage references
      </Link>
      <Link to="/desk" className={textButton}>
        Desk
      </Link>
      <Link to="/history" className={textButton}>
        History
      </Link>
    </>
  );
}

function Navigation({ user }: { user: CurrentUser }) {
  const logOut = useLogOut();

  return (
    <nav className="flex items-center gap-6">
      <Link to="/" className={textButton}>
        Catalogue
      </Link>
      {user.role === "LIBRARIAN" ? (
        <LibrarianLinks />
      ) : (
        <MemberLinks balanceCents={user.balanceCents} />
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
        {me.data && <Navigation user={me.data} />}
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
