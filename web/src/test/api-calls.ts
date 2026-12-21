import type { stubApi } from "./render-app";

export function callsTo(fetchMock: ReturnType<typeof stubApi>, method: string, path: string) {
  return fetchMock.mock.calls.filter(([input, init]) => {
    return (init?.method ?? "GET") === method && new URL(input, "http://localhost").pathname === `/api/v1${path}`;
  });
}
