import { useId, useState, type SubmitEvent } from "react";
import { useTopUp } from "#src/api/wallet";
import { businessErrorMessage } from "#src/api/business-error-messages";
import { input, primaryButton } from "#src/components/ui-classes";
import { TOP_UP_RANGE_MESSAGE, parseEuroInput } from "./money-input";

const DEFAULT_AMOUNT = "20.00";

export function TopUpForm() {
  const amountId = useId();
  const errorId = useId();
  const [amount, setAmount] = useState(DEFAULT_AMOUNT);
  const [rangeError, setRangeError] = useState("");
  const topUp = useTopUp();
  const errorMessage = rangeError === "" && topUp.isError ? businessErrorMessage(topUp.error) : rangeError;

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const amountCents = parseEuroInput(amount);
    if (amountCents === null) {
      setRangeError(TOP_UP_RANGE_MESSAGE);
      return;
    }
    setRangeError("");
    topUp.mutate(amountCents);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <label htmlFor={amountId} className="block font-semibold">
        Top up (EUR)
      </label>
      <div className="flex items-center gap-3">
        <input
          id={amountId}
          inputMode="decimal"
          value={amount}
          aria-invalid={rangeError !== ""}
          aria-describedby={errorMessage === "" ? undefined : errorId}
          onChange={(event) => {
            setAmount(event.target.value);
            setRangeError("");
            topUp.reset();
          }}
          className={`${input} max-w-40`}
        />
        <button type="submit" disabled={topUp.isPending} className={primaryButton}>
          Pay
        </button>
      </div>
      {errorMessage === "" ? null : (
        <p id={errorId} role="alert" className="text-sm text-red-700">
          {errorMessage}
        </p>
      )}
    </form>
  );
}
