import { useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { apiRequest } from "#src/api/http-client";
import { referencesKeys, type ReferenceDetail } from "#src/features/catalogue/references-api";

export interface ReferenceBody {
  title: string;
  author: string;
  publisher: string;
  year: number | null;
  retailPriceCents: number;
  copies: number;
}

export interface CreateReferenceBody extends ReferenceBody {
  isbn: string;
}

const CONFLICT_STATUS = 409;

type ReferenceMutation<TVariables, TResult> = UseMutationResult<TResult, ApiError, TVariables>;

function useReferenceMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
): ReferenceMutation<TVariables, TResult> {
  const queryClient = useQueryClient();
  return useMutation<TResult, ApiError, TVariables>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: referencesKeys.all }),
    onError: (error) =>
      error.status === CONFLICT_STATUS ? queryClient.invalidateQueries({ queryKey: referencesKeys.all }) : undefined,
  });
}

export function useAddReference(): ReferenceMutation<CreateReferenceBody, ReferenceDetail> {
  return useReferenceMutation((body) =>
    apiRequest<ReferenceDetail>("/references", { method: "POST", body: JSON.stringify(body) }),
  );
}

export function useEditReference(id: string): ReferenceMutation<ReferenceBody, ReferenceDetail> {
  return useReferenceMutation((body) =>
    apiRequest<ReferenceDetail>(`/references/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
  );
}

export function useDeleteReference(): ReferenceMutation<string, undefined> {
  return useReferenceMutation((id) =>
    apiRequest<undefined>(`/references/${encodeURIComponent(id)}`, { method: "DELETE" }),
  );
}
