import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "#src/api/http-client";
import { referencesKeys } from "#src/features/catalogue/references-api";
import { borrowingsKeys } from "#src/features/circulation/circulation-api";

function waitlistPath(referenceId: string): string {
  return `/references/${encodeURIComponent(referenceId)}/waitlist`;
}

export function joinWaitlist(referenceId: string): Promise<unknown> {
  return apiRequest<unknown>(waitlistPath(referenceId), { method: "POST", body: JSON.stringify({}) });
}

export function leaveWaitlist(referenceId: string): Promise<void> {
  return apiRequest<undefined>(waitlistPath(referenceId), { method: "DELETE" });
}

function useWaitlistMutation(referenceId: string, request: (referenceId: string) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => request(referenceId),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: referencesKeys.detail(referenceId) }),
        queryClient.invalidateQueries({ queryKey: referencesKeys.searches }),
        queryClient.invalidateQueries({ queryKey: borrowingsKeys.all }),
      ]),
  });
}

export function useJoinWaitlist(referenceId: string) {
  return useWaitlistMutation(referenceId, joinWaitlist);
}

export function useLeaveWaitlist(referenceId: string) {
  return useWaitlistMutation(referenceId, leaveWaitlist);
}
