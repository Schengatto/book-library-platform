import { input } from "#src/components/ui-classes";

interface ReferenceFieldProps {
  name: string;
  label: string;
  value: string;
  error: string | undefined;
  hint?: string | undefined;
  readOnly?: boolean;
  className?: string | undefined;
  inputClassName?: string | undefined;
  onChange: (value: string) => void;
}

export function ReferenceField({
  name,
  label,
  value,
  error,
  hint,
  readOnly = false,
  className = "",
  inputClassName = "",
  onChange,
}: ReferenceFieldProps) {
  const errorId = `${name}-error`;
  return (
    <div className={`space-y-1 ${className}`}>
      <label htmlFor={name} className="block font-semibold text-ink">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={name}
          type="text"
          value={value}
          readOnly={readOnly}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className={`${input} ${inputClassName}`}
        />
        {hint !== undefined && <span className="whitespace-nowrap text-sm text-gray-600">{hint}</span>}
      </div>
      {error !== undefined && (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
