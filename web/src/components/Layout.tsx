import { NavLink, Outlet, useLocation } from "react-router";
import { useMe, type CurrentUser } from "#src/api/auth";
import { formatEuros } from "#src/components/format-euros";
import { focusRing } from "#src/components/ui-classes";
import { RouteErrorBoundary } from "./RouteErrorBoundary";
import { useLogOut } from "./session-hooks";
import { Wordmark } from "./Wordmark";

const navLink = `rounded-lg px-3 py-1.5 text-sm font-medium text-ink-2 hover:bg-raised hover:text-ink aria-[current=page]:bg-raised aria-[current=page]:text-ink ${focusRing}`;

function MemberLinks({ balanceCents }: { balanceCents: number }) {
  return (
    <>
      <NavLink to="/me/loans" className={navLink}>
        My loans
      </NavLink>
      <NavLink to="/wallet" className={navLink}>
        Wallet{" "}
        <span className="sr-only">balance</span>{" "}
        <span className="font-normal text-ink-2 tabular-nums">{formatEuros(balanceCents)}</span>
      </NavLink>
      <NavLink to="/account" className={navLink}>
        Account
      </NavLink>
    </>
  );
}

function LibrarianLinks() {
  return (
    <>
      <NavLink to="/manage/references" className={navLink}>
        Manage references
      </NavLink>
      <NavLink to="/desk" className={navLink}>
        Desk
      </NavLink>
      <NavLink to="/history" className={navLink}>
        History
      </NavLink>
      <NavLink to="/imports" className={navLink}>
        Imports
      </NavLink>
    </>
  );
}

function Navigation({ user }: { user: CurrentUser }) {
  const logOut = useLogOut();

  return (
    <nav aria-label="Main" className="flex w-full flex-wrap items-center gap-1 md:w-auto">
      <NavLink to="/" end className={navLink}>
        Catalogue
      </NavLink>
      {user.role === "LIBRARIAN" ? (
        <LibrarianLinks />
      ) : (
        <MemberLinks balanceCents={user.balanceCents} />
      )}
      <button type="button" className={navLink} onClick={logOut}>
        Log out
      </button>
    </nav>
  );
}

export function Layout() {
  const me = useMe();
  const location = useLocation();
  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-3 md:px-6">
          <Wordmark />
          {me.data && <Navigation user={me.data} />}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:px-6">
        <RouteErrorBoundary resetKey={location.key}>
          <Outlet />
        </RouteErrorBoundary>
      </main>
    </div>
  );
}
