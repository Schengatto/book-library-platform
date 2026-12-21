import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState, type SubmitEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { confirmPasswordReset, endSession, type PasswordResetConfirmation } from "#src/api/auth";
import { formErrorMessage } from "#src/components/form-error-message";
import { fieldLabel, input, primaryButton } from "#src/components/ui-classes";
import { authHeading, authLink } from "./auth-classes";
import { NewPasswordField } from "./NewPasswordField";
import { readResetToken } from "./reset-token";

const LINK_INVALID_MESSAGE = "Link expired or already used";
const PASSWORDS_DIFFER_MESSAGE = "The two passwords do not match";

function InvalidLink() {
  return (
    <section className="space-y-5">
      <h1 className={authHeading}>Reset password</h1>
      <p role="alert" className="text-red-700">
        {LINK_INVALID_MESSAGE}
      </p>
      <Link to="/forgot-password" className={authLink}>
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
    <section>
      <h1 className={authHeading}>Reset password</h1>
      <form
        className="mt-7 space-y-5"
        onSubmit={(event) => {
          submit(event, token);
        }}
      >
        <NewPasswordField label="New password" value={password} onChange={setPassword} />
        <label className="block space-y-1.5">
          <span className={fieldLabel}>Repeat new password</span>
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
        <button type="submit" disabled={confirmation.isPending} className={`w-full ${primaryButton}`}>
          Set new password
        </button>
      </form>
    </section>
  );
}
