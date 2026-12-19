import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type KeyboardEvent, type SubmitEvent } from "react";
import { deleteAccount } from "#src/api/account";
import type { ApiError } from "#src/api/api-error";
import { ME_QUERY_KEY } from "#src/api/auth";
import { useCloseSession } from "#src/components/session-hooks";
import { card, dangerButton, input, textButton } from "#src/components/ui-classes";
import { deletionErrorMessage } from "./deletion-error-message";

const CONFLICT_STATUS = 409;

interface DeleteAccountDialogProps {
  onClose: () => void;
}

export function DeleteAccountDialog({ onClose }: DeleteAccountDialogProps) {
  const titleId = useId();
  const warningId = useId();
  const errorId = useId();
  const queryClient = useQueryClient();
  const closeSession = useCloseSession();
  const [password, setPassword] = useState("");
  const deletion = useMutation<undefined, ApiError, string>({
    mutationFn: deleteAccount,
    onSuccess: closeSession,
    onError: (error) => {
      if (error.status === CONFLICT_STATUS) {
        void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      }
    },
  });
  const wrongPassword = deletion.error?.code === "WRONG_PASSWORD";

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    deletion.mutate(password);
  }

  function closeOnEscape(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      onClose();
    }
  }

  return (
    <div
      role="dialog"
      aria-labelledby={titleId}
      aria-describedby={warningId}
      onKeyDown={closeOnEscape}
      className={`space-y-3 ${card}`}
    >
      <h2 id={titleId} className="text-lg font-extrabold tracking-tight text-ink">
        Delete your account?
      </h2>
      <p id={warningId} className="text-sm text-gray-600">
        A positive balance is lost and your waitlist entries are removed. This cannot be undone.
      </p>
      <form className="space-y-3" onSubmit={submit}>
        <label className="block space-y-1">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            autoComplete="current-password"
            autoFocus
            required
            aria-invalid={wrongPassword}
            aria-describedby={wrongPassword ? errorId : undefined}
            className={input}
          />
        </label>
        {deletion.isError && (
          <p id={errorId} role="alert" className="text-red-700">
            {deletionErrorMessage(deletion.error)}
          </p>
        )}
        <div className="flex items-center gap-4">
          <button type="submit" disabled={deletion.isPending} className={dangerButton}>
            Delete my account
          </button>
          <button type="button" onClick={onClose} className={textButton}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
