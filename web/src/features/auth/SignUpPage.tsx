import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type SubmitEvent } from "react";
import { Link, Navigate } from "react-router";
import type { ApiError } from "#src/api/api-error";
import { signUp, startSession, useMe, type Credentials, type CurrentUser } from "#src/api/auth";
import { formErrorMessage } from "#src/components/form-error-message";
import { fieldLabel, input, primaryButton } from "#src/components/ui-classes";
import { authHeading, authLink, authSecondaryLink } from "./auth-classes";
import { NewPasswordField } from "./NewPasswordField";

export function SignUpPage() {
  const emailErrorId = useId();
  const queryClient = useQueryClient();
  const me = useMe();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const signUpRequest = useMutation<CurrentUser, ApiError, Credentials>({
    mutationFn: signUp,
    onSuccess: (user) => startSession(queryClient, user),
  });

  if (me.data) {
    return <Navigate to="/" replace />;
  }

  const { error } = signUpRequest;
  const emailError = error?.code === "EMAIL_TAKEN" ? error.message : null;
  const formError = error && emailError === null ? formErrorMessage(error) : null;

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    signUpRequest.mutate({ email, password });
  }

  return (
    <section>
      <h1 className={authHeading}>Sign up</h1>
      <form className="mt-7 space-y-5" onSubmit={submit}>
        <label className="block space-y-1.5">
          <span className={fieldLabel}>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
            autoComplete="email"
            required
            aria-invalid={emailError !== null}
            aria-describedby={emailError === null ? undefined : emailErrorId}
            className={input}
          />
        </label>
        {emailError !== null && (
          <p id={emailErrorId} role="alert" className="text-sm text-red-700">
            {emailError}
          </p>
        )}
        <NewPasswordField label="Password" value={password} onChange={setPassword} />
        {formError !== null && (
          <p role="alert" className="text-red-700">
            {formError}
          </p>
        )}
        <button type="submit" disabled={signUpRequest.isPending} className={`w-full ${primaryButton}`}>
          Sign up
        </button>
      </form>
      <p className={authSecondaryLink}>
        <Link to="/login" className={authLink}>
          Already have an account? Log in
        </Link>
      </p>
    </section>
  );
}
