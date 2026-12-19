import { useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { Navigate, useSearchParams } from "react-router";
import { ApiError } from "#src/api/api-error";
import { login, startSession, useMe } from "#src/api/auth";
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
    <section className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">Log in</h1>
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
            className="w-full rounded border border-gray-300 px-3 py-2"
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
            className="w-full rounded border border-gray-300 px-3 py-2"
          />
        </label>
        {errorMessage !== null && (
          <p role="alert" className="text-red-700">
            {errorMessage}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
        >
          Log in
        </button>
      </form>
    </section>
  );
}
