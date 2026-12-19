import { Navigate, Outlet, useLocation } from "react-router";
import { useMe, type Role } from "#src/api/auth";
import { NotFoundPage } from "./NotFoundPage";

interface RequireRoleProps {
  roles: Role[];
}

export function RequireRole({ roles }: RequireRoleProps) {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) {
    return <p className="text-gray-500">Loading</p>;
  }
  if (me.isError) {
    return (
      <div role="alert" className="space-y-2 text-red-700">
        <p>Your session could not be checked.</p>
        <button type="button" className="font-semibold underline" onClick={() => void me.refetch()}>
          Retry
        </button>
      </div>
    );
  }
  if (!me.data) {
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?returnTo=${returnTo}`} replace />;
  }
  if (!roles.includes(me.data.role)) {
    return <NotFoundPage />;
  }
  return <Outlet />;
}
