import { useQuery, type QueryClient, type UseQueryResult } from "@tanstack/react-query";
import { ApiError } from "./api-error";
import { apiRequest } from "./http-client";

export type Role = "MEMBER" | "LIBRARIAN";

export interface CurrentUser {
  id: string;
  email: string;
  role: Role;
  balanceCents: number;
  commitments: number;
}

export interface Credentials {
  email: string;
  password: string;
}

export const ME_QUERY_KEY = ["me"] as const;

const ME_STALE_TIME_MS = 30_000;

async function fetchMe(): Promise<CurrentUser | null> {
  try {
    return await apiRequest<CurrentUser>("/auth/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export function useMe(): UseQueryResult<CurrentUser | null, ApiError> {
  return useQuery<CurrentUser | null, ApiError>({
    queryKey: ME_QUERY_KEY,
    queryFn: fetchMe,
    staleTime: ME_STALE_TIME_MS,
  });
}

export function login(credentials: Credentials): Promise<CurrentUser> {
  return apiRequest<CurrentUser>("/auth/login", { method: "POST", body: JSON.stringify(credentials) });
}

export function signUp(credentials: Credentials): Promise<CurrentUser> {
  return apiRequest<CurrentUser>("/auth/signup", { method: "POST", body: JSON.stringify(credentials) });
}

export async function requestPasswordReset(email: string): Promise<undefined> {
  await apiRequest<unknown>("/auth/password-reset/request", { method: "POST", body: JSON.stringify({ email }) });
}

export interface PasswordResetConfirmation {
  token: string;
  password: string;
}

export async function confirmPasswordReset(confirmation: PasswordResetConfirmation): Promise<undefined> {
  await apiRequest<undefined>("/auth/password-reset/confirm", { method: "POST", body: JSON.stringify(confirmation) });
}

export async function logout(): Promise<void> {
  await apiRequest<undefined>("/auth/logout", { method: "POST" });
}

export async function startSession(queryClient: QueryClient, user: CurrentUser): Promise<void> {
  await queryClient.cancelQueries({ queryKey: ME_QUERY_KEY });
  queryClient.setQueryData(ME_QUERY_KEY, user);
}

export function endSession(queryClient: QueryClient): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_QUERY_KEY[0] });
  queryClient.getMutationCache().clear();
  queryClient.setQueryData(ME_QUERY_KEY, null);
}
