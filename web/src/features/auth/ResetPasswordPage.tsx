import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState, type SubmitEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { confirmPasswordReset, endSession, type PasswordResetConfirmation } from "#src/api/auth";
import { formErrorMessage } from "#src/components/form-error-message";
import { input, pageHeading, primaryButton, roomyCard, textButton } from "#src/components/ui-classes";
import { NewPasswordField } from "./NewPasswordField";
import { readResetToken } from "./reset-token";

const LINK_INVALID_MESSAGE = "Link expired or already used";
const PASSWORDS_DIFFER_MESSAGE = "The two passwords do not match";

function InvalidLink() {
  return (
    <section className={`mx-auto max-w-sm space-y-4 ${roomyCard}`}>
      <h1 className={pageHeading}>Reset password</h1>
      <p role="alert" className="text-red-700">
        {LINK_INVALID_MESSAGE}
      </p>
      <Link to="/forgot-password" className={textButton}>
        Ask for a new link
      </Link>
    </section>
  );
}

function useResetTokenFromFragment(): string | null {
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => readResetToken(location.hash));

  useEffect(() => {
    if (location.hash !== "") {
      void navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    }
  }, [location, navigate]);

  return token;
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const errorMessageId = useId();
  const token = useResetTokenFromFragment();
  const [password, setPassword] = useState("");
  const [repeatedPassword, setRepeatedPassword] = useState("");
  const [passwordsDiffer, setPasswordsDiffer] = useState(false);
  const confirmation = useMutation<undefined, ApiError, PasswordResetConfirmation>({
    mutationFn: confirmPasswordReset,
    onSuccess: () => {
      endSession(queryClient);
      return navigate("/login", { replace: true });
    },
  });

  if (token === null || confirmation.error?.code === "RESET_LINK_INVALID") {
    return <InvalidLink />;
  }

  function submit(event: SubmitEvent<HTMLFormElement>, resetToken: string): void {
    event.preventDefault();
    const differ = password !== repeatedPassword;
    setPasswordsDiffer(differ);
    if (!differ) {
      confirmation.mutate({ token: resetToken, password });
    }
  }

  const errorMessage = passwordsDiffer
    ? PASSWORDS_DIFFER_MESSAGE
    : confirmation.error && formErrorMessage(confirmation.error);

  return (
    <section className={`mx-auto max-w-sm space-y-4 ${roomyCard}`}>
      <h1 className={pageHeading}>Reset password</h1>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          submit(event, token);
        }}
      >
        <NewPasswordField label="New password" value={password} onChange={setPassword} />
        <label className="block space-y-1">
          <span>Repeat new password</span>
          <input
            type="password"
            value={repeatedPassword}
            onChange={(event) => {
              setRepeatedPassword(event.target.value);
            }}
            autoComplete="new-password"
            required
            aria-invalid={passwordsDiffer}
            aria-describedby={passwordsDiffer ? errorMessageId : undefined}
            className={input}
          />
        </label>
        {errorMessage && (
          <p id={errorMessageId} role="alert" className="text-red-700">
            {errorMessage}
          </p>
        )}
        <button type="submit" disabled={confirmation.isPending} className={primaryButton}>
          Set new password
        </button>
      </form>
    </section>
  );
}
