export interface SerializedRequest {
  url?: string | undefined;
  query?: unknown;
  [key: string]: unknown;
}

export function omitQueryString(request: SerializedRequest): SerializedRequest {
  const withoutQuery = Object.fromEntries(Object.entries(request).filter(([key]) => key !== "query"));
  return { ...withoutQuery, url: request.url?.split("?")[0] };
}
