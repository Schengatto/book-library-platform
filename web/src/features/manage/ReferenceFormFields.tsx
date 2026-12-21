import { sectionHeading } from "#src/components/ui-classes";
import { ReferenceField } from "./ReferenceField";
import type { FieldErrors, FieldName, ReferenceFormValues } from "./reference-form-values";

interface FieldLayout {
  name: FieldName;
  label: string;
  className?: string;
  inputClassName?: string;
}

const BOOK_FIELDS: FieldLayout[] = [
  { name: "isbn", label: "ISBN", inputClassName: "font-mono" },
  { name: "year", label: "Year", inputClassName: "tabular-nums" },
  { name: "title", label: "Title", className: "md:col-span-2" },
  { name: "author", label: "Author" },
  { name: "publisher", label: "Publisher" },
];

const STOCK_FIELDS: FieldLayout[] = [
  { name: "retailPrice", label: "Retail price (EUR)", inputClassName: "tabular-nums" },
  { name: "copies", label: "Copies", inputClassName: "tabular-nums" },
];

interface ReferenceFormFieldsProps {
  values: ReferenceFormValues;
  fieldErrors: FieldErrors;
  isbnLocked: boolean;
  committed: number | null;
  onChange: (name: FieldName, value: string) => void;
}

export function ReferenceFormFields({ values, fieldErrors, isbnLocked, committed, onChange }: ReferenceFormFieldsProps) {
  const renderFieldset = (legend: string, fields: FieldLayout[]) => (
    <fieldset className="min-w-0">
      <legend className={`mb-4 ${sectionHeading}`}>{legend}</legend>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
        {fields.map(({ name, label, className, inputClassName }) => (
          <ReferenceField
            key={name}
            name={name}
            label={label}
            value={values[name]}
            error={fieldErrors[name]}
            readOnly={name === "isbn" && isbnLocked}
            hint={name === "copies" && committed !== null ? `(${String(committed)} held or on loan)` : undefined}
            className={className}
            inputClassName={inputClassName}
            onChange={(value) => {
              onChange(name, value);
            }}
          />
        ))}
      </div>
    </fieldset>
  );

  return (
    <>
      {renderFieldset("Book", BOOK_FIELDS)}
      {renderFieldset("Stock", STOCK_FIELDS)}
    </>
  );
}
