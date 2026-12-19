interface ReferenceFieldProps {
  name: string;
  label: string;
  value: string;
  error: string | undefined;
  hint?: string | undefined;
  readOnly?: boolean;
  onChange: (value: string) => void;
}

export function ReferenceField({ name, label, value, error, hint, readOnly = false, onChange }: ReferenceFieldProps) {
  const errorId = `${name}-error`;
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="block">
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
          className="w-full rounded border border-gray-300 px-3 py-2 read-only:bg-gray-100"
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
