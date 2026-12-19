import { useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { Navigate, useSearchParams } from "react-router";
import { ApiError } from "#src/api/api-error";
import { login, startSession, useMe } from "#src/api/auth";
import { input, pageHeading, primaryButton, roomyCard } from "#src/components/ui-classes";
import { safeReturnPath } from "./return-path";

export function LoginPage() {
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
      setErrorMessage(error instanceof ApiError ? error.message : "Something went wrong");
      setSubmitting(false);
    }
  }

  return (
    <section className={`mx-auto max-w-sm space-y-4 ${roomyCard}`}>
      <h1 className={pageHeading}>Log in</h1>
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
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
        <label className="block space-y-1">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
            autoComplete="current-password"
            required
            className={input}
          />
        </label>
        {errorMessage !== null && (
          <p role="alert" className="text-red-700">
            {errorMessage}
          </p>
        )}
        <button type="submit" disabled={submitting} className={primaryButton}>
          Log in
        </button>
      </form>
    </section>
  );
}
