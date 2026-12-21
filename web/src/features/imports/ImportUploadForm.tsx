import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { formErrorMessage } from "#src/components/form-error-message";
import { card, fieldLabel, primaryButton } from "#src/components/ui-classes";
import { useUploadImport } from "./imports-api";

export interface UploadedRunState {
  justUploaded: boolean;
}

const UPLOAD_ERROR_MESSAGES: Record<number, string> = {
  413: "The file is too large, the limit is 5 MB",
  415: "The file must be a CSV file",
};

function UploadError({ error }: { error: ApiError }) {
  const runningRunId = error.code === "IMPORT_IN_PROGRESS" ? error.details.runId : null;
  return (
    <p role="alert" className="text-red-700">
      {UPLOAD_ERROR_MESSAGES[error.status] ?? formErrorMessage(error)}
      {typeof runningRunId === "string" ? (
        <>
          {" "}
          <Link to={`/imports/${runningRunId}`} className="font-semibold underline">
            Open the running import
          </Link>
        </>
      ) : null}
    </p>
  );
}

export function ImportUploadForm() {
  const navigate = useNavigate();
  const upload = useUploadImport();
  const [file, setFile] = useState<File | null>(null);

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (file === null) return;
    upload.mutate(file, {
      onSuccess: ({ runId }) => {
        void navigate(`/imports/${runId}`, { state: { justUploaded: true } satisfies UploadedRunState });
      },
    });
  }

  return (
    <form className={`${card} space-y-3`} onSubmit={submit}>
      <label className="block space-y-1.5">
        <span className={fieldLabel}>CSV file</span>
        <input
          type="file"
          accept=".csv,text/csv"
          className="block text-sm"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
          }}
        />
      </label>
      <button type="submit" className={primaryButton} disabled={file === null || upload.isPending}>
        Import
      </button>
      {upload.error ? <UploadError error={upload.error} /> : null}
    </form>
  );
}
