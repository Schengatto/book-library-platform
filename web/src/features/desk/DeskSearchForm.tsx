import { useState, type SubmitEvent } from "react";
import { input, primaryButton } from "#src/components/ui-classes";
import type { DeskQuery } from "./desk-api";

interface DeskSearchFormProps {
  onSearch: (query: DeskQuery) => void;
}

export function DeskSearchForm({ onSearch }: DeskSearchFormProps) {
  const [email, setEmail] = useState("");
  const [isbn, setIsbn] = useState("");
  const [isMissingInput, setIsMissingInput] = useState(false);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedIsbn = isbn.trim();
    if (trimmedEmail !== "") {
      onSearch({ email: trimmedEmail });
      return;
    }
    if (trimmedIsbn !== "") {
      onSearch({ isbn: trimmedIsbn });
      return;
    }
    setIsMissingInput(true);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end">
      <label className="block space-y-1 md:min-w-64">
        <span className="text-sm font-semibold">Member email</span>
        <input
          type="text"
          className={input}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setIsbn("");
            setIsMissingInput(false);
          }}
        />
      </label>
      <span className="text-gray-600 md:pb-2">or</span>
      <label className="block space-y-1 md:min-w-64">
        <span className="text-sm font-semibold">ISBN</span>
        <input
          type="text"
          className={input}
          value={isbn}
          onChange={(event) => {
            setIsbn(event.target.value);
            setEmail("");
            setIsMissingInput(false);
          }}
        />
      </label>
      <button type="submit" className={`self-start md:self-auto ${primaryButton}`}>
        Search
      </button>
      {isMissingInput ? (
        <p role="alert" className="w-full text-sm text-red-700">
          Enter a member email or an ISBN
        </p>
      ) : null}
    </form>
  );
}
