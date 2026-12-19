export type AppErrorStatus = 400 | 401 | 403 | 404 | 409 | 415 | 422 | 429;

export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: AppErrorStatus,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "AppError";
  }
}
