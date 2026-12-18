export interface JobFailureLogFields {
  queue: string;
  jobId: string | undefined;
  jobName: string | undefined;
  attemptsMade: number | undefined;
  errorName: string;
  errorCode?: string;
}

interface FailedJobSummary {
  id?: string;
  name?: string;
  attemptsMade?: number;
}

function readErrorCode(error: Error): string | undefined {
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

export function buildJobFailureLogFields(
  queue: string,
  job: FailedJobSummary | undefined,
  error: Error,
): JobFailureLogFields {
  const errorCode = readErrorCode(error);
  return {
    queue,
    jobId: job?.id,
    jobName: job?.name,
    attemptsMade: job?.attemptsMade,
    errorName: error.name,
    ...(errorCode === undefined ? {} : { errorCode }),
  };
}
