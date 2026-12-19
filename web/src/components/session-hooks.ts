import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { endSession, logout } from "#src/api/auth";

export function useCloseSession(): () => void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return () => {
    endSession(queryClient);
    void navigate("/login", { replace: true, flushSync: true });
  };
}

export function useLogOut(): () => void {
  const closeSession = useCloseSession();
  return () => {
    void logout()
      .catch(() => undefined)
      .finally(closeSession);
  };
}
