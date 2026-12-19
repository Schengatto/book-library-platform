import { useMutation } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { Link } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { requestPasswordReset } from "#src/api/auth";
import { formErrorMessage } from "#src/components/form-error-message";
import { input, pageHeading, primaryButton, roomyCard, textButton } from "#src/components/ui-classes";

const REQUEST_RECEIVED_MESSAGE = "If an account exists, we sent you an email";

function outcomeMessage(error: ApiError | null): string {
  return error?.code === "RATE_LIMITED" ? formErrorMessage(error) : REQUEST_RECEIVED_MESSAGE;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const resetRequest = useMutation<undefined, ApiError, string>({ mutationFn: requestPasswordReset });

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    resetRequest.mutate(email);
  }

  const settled = resetRequest.isSuccess || resetRequest.isError;

  return (
    <section className={`mx-auto max-w-sm space-y-4 ${roomyCard}`}>
      <h1 className={pageHeading}>Forgot password</h1>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block space-y-1">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
            autoComplete="email"
            required
            className={input}
          />
        </label>
        <p role="status">{settled ? outcomeMessage(resetRequest.error) : ""}</p>
        <button type="submit" disabled={resetRequest.isPending} className={primaryButton}>
          Send reset link
        </button>
      </form>
      <Link to="/login" className={`text-sm ${textButton}`}>
        Back to log in
      </Link>
    </section>
  );
}
