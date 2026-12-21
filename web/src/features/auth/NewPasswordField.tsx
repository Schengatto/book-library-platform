import { useId } from "react";
import { fieldLabel, input } from "#src/components/ui-classes";

const PASSWORD_MIN_LENGTH = 10;

interface NewPasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function NewPasswordField({ label, value, onChange }: NewPasswordFieldProps) {
  const hintId = useId();
  return (
    <div className="space-y-1">
      <label className="block space-y-1.5">
        <span className={fieldLabel}>{label}</span>
        <input
          type="password"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          required
          aria-describedby={hintId}
          className={input}
        />
      </label>
      <p id={hintId} className="text-sm text-gray-600">
        At least {PASSWORD_MIN_LENGTH} characters
      </p>
    </div>
  );
}
