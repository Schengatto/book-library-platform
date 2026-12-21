import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type SubmitEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { login, startSession, useMe } from "#src/api/auth";
import { formErrorMessage } from "#src/components/form-error-message";
import { fieldLabel, focusRing, input, primaryButton } from "#src/components/ui-classes";
import { authHeading, authLead, authLink, authSecondaryLink } from "./auth-classes";
import { safeReturnPath } from "./return-path";

export function LoginPage() {
  const emailId = useId();
  const passwordId = useId();
  const queryClient = useQueryClient();
  const me = useMe();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (me.data) {
    return <Navigate to={safeReturnPath(searchParams.get("returnTo"))} replace />;
  }

  async function submit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await startSession(queryClient, await login({ email, password }));
    } catch (error) {
      setErrorMessage(formErrorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <section>
      <h1 className={authHeading}>Log in</h1>
      <p className={authLead}>Search the catalogue, hold a copy and collect it at the front desk</p>
      <form className="mt-7 grid gap-5" onSubmit={(event) => void submit(event)}>
        <div className="grid gap-1.5">
          <label htmlFor={emailId} className={fieldLabel}>
            Email
          </label>
          <input
            id={emailId}
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
            autoComplete="email"
            required
            className={input}
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={passwordId} className={fieldLabel}>
            Password
          </label>
          <input
            id={passwordId}
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            autoComplete="current-password"
            required
            className={input}
          />
          <Link
            to="/forgot-password"
            className={`justify-self-end text-[13px] text-ink-2 underline underline-offset-3 hover:text-ink ${focusRing}`}
          >
            Forgot password?
          </Link>
        </div>
        {errorMessage !== null && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        <button type="submit" disabled={submitting} className={`w-full ${primaryButton}`}>
          Log in
        </button>
      </form>
      <p className={authSecondaryLink}>
        New member?{" "}
        <Link to="/signup" className={authLink}>
          Create an account
        </Link>
      </p>
    </section>
  );
}
