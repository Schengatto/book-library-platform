import { useRef, useState, type ChangeEvent, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { formErrorMessage } from "#src/components/form-error-message";
import { card, fieldLabel, primaryButton } from "#src/components/ui-classes";
import { useUploadImport } from "./imports-api";
import { UPLOAD_ERROR_MESSAGES, uploadFileRefusal } from "./upload-file-check";

export interface UploadedRunState {
  justUploaded: boolean;
}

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
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  function clearFileInput(): void {
    if (fileInput.current) fileInput.current.value = "";
    setFile(null);
  }

  function pickFile(event: ChangeEvent<HTMLInputElement>): void {
    const picked = event.target.files?.[0] ?? null;
    const pickedRefusal = picked === null ? null : uploadFileRefusal(picked);
    upload.reset();
    setRefusal(pickedRefusal);
    setFile(pickedRefusal === null ? picked : null);
  }

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (file === null) return;
    upload.mutate(file, {
      onSuccess: ({ runId }) => {
        void navigate(`/imports/${runId}`, { state: { justUploaded: true } satisfies UploadedRunState });
      },
      onError: clearFileInput,
    });
  }

  return (
    <form className={`${card} space-y-3`} onSubmit={submit}>
      <label className="block space-y-1.5">
        <span className={fieldLabel}>CSV file</span>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="block text-sm"
          onChange={pickFile}
        />
      </label>
      <button type="submit" className={primaryButton} disabled={file === null || upload.isPending}>
        Import
      </button>
      {refusal ? (
        <p role="alert" className="text-red-700">
          {refusal}
        </p>
      ) : null}
      {upload.error ? <UploadError error={upload.error} /> : null}
    </form>
  );
}
