import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import type { ApiError } from "#src/api/api-error";
import { apiRequest } from "#src/api/http-client";
import { refreshWhileRunning } from "./import-polling";

export type ImportRunStatus = "RUNNING" | "COMPLETED" | "ABORTED";

export interface ImportRun {
  id: string;
  source: string;
  status: ImportRunStatus;
  startedAt: string;
  finishedAt: string | null;
  recordsRead: number;
  inserted: number;
  existing: number;
  skipped: number;
  anomaliesByKind: Record<string, number>;
}

export interface ImportAnomaly {
  id: string;
  kind: string;
  line: number;
  rowId: string | null;
  isbn: string | null;
  detail: string | null;
}

export interface CursorPage<Item> {
  items: Item[];
  nextCursor: string | null;
}

export type CursorPages<Item> = InfiniteData<CursorPage<Item>, string | undefined>;

export const importKeys = {
  runs: ["imports", "runs"] as const,
  run: (runId: string) => ["imports", "run", runId] as const,
  anomalies: (runId: string, kind: string) => ["imports", "anomalies", runId, kind] as const,
};

export const IMPORT_STATUS_LABELS: Record<ImportRunStatus, string> = {
  RUNNING: "Running",
  COMPLETED: "Completed",
  ABORTED: "Aborted",
};

export function countAnomalies(run: ImportRun): number {
  return Object.values(run.anomaliesByKind).reduce((total, count) => total + count, 0);
}

export function flattenPages<Item extends { id: string }>(pages: CursorPage<Item>[]): Item[] {
  const itemsById = new Map<string, Item>();
  for (const item of pages.flatMap((page) => page.items)) {
    if (!itemsById.has(item.id)) {
      itemsById.set(item.id, item);
    }
  }
  return [...itemsById.values()];
}

function withCursor(path: string, params: URLSearchParams, cursor: string | undefined): string {
  if (cursor !== undefined) {
    params.set("cursor", cursor);
  }
  const query = params.toString();
  return query === "" ? path : `${path}?${query}`;
}

export function useImportRuns(): UseInfiniteQueryResult<CursorPages<ImportRun>, ApiError> {
  return useInfiniteQuery<
    CursorPage<ImportRun>,
    ApiError,
    CursorPages<ImportRun>,
    typeof importKeys.runs,
    string | undefined
  >({
    queryKey: importKeys.runs,
    queryFn: ({ pageParam, signal }) =>
      apiRequest<CursorPage<ImportRun>>(withCursor("/imports", new URLSearchParams(), pageParam), { signal }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchInterval: ({ state }) => refreshWhileRunning(state.data?.pages.flatMap((page) => page.items) ?? [], Date.now()),
  });
}

export const WORKER_PICKUP_POLL_MS = 2000;

export function useImportRun(runId: string, awaitingWorker = false): UseQueryResult<ImportRun, ApiError> {
  return useQuery<ImportRun, ApiError>({
    queryKey: importKeys.run(runId),
    queryFn: ({ signal }) => apiRequest<ImportRun>(`/imports/${encodeURIComponent(runId)}`, { signal }),
    refetchInterval: ({ state }) => {
      if (awaitingWorker && state.error?.status === 404) return WORKER_PICKUP_POLL_MS;
      return refreshWhileRunning(state.data ? [state.data] : [], Date.now());
    },
  });
}

export interface UploadedImport {
  runId: string;
}

export function useUploadImport(): UseMutationResult<UploadedImport, ApiError, File> {
  const queryClient = useQueryClient();
  return useMutation<UploadedImport, ApiError, File>({
    mutationFn: (file) =>
      apiRequest<UploadedImport>("/imports", { method: "POST", body: file, headers: { "Content-Type": "text/csv" } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: importKeys.runs }),
  });
}

export function useImportAnomalies(
  run: ImportRun,
  kind: string,
): UseInfiniteQueryResult<CursorPages<ImportAnomaly>, ApiError> {
  const runId = run.id;
  return useInfiniteQuery<
    CursorPage<ImportAnomaly>,
    ApiError,
    CursorPages<ImportAnomaly>,
    ReturnType<typeof importKeys.anomalies>,
    string | undefined
  >({
    queryKey: importKeys.anomalies(runId, kind),
    queryFn: ({ pageParam, signal }) =>
      apiRequest<CursorPage<ImportAnomaly>>(
        withCursor(`/imports/${encodeURIComponent(runId)}/anomalies`, new URLSearchParams({ kind }), pageParam),
        { signal },
      ),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchInterval: () => refreshWhileRunning([run], Date.now()),
  });
}
