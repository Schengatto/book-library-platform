import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "#src/api/api-error";
import { pageHeading, primaryButton, textButton } from "#src/components/ui-classes";
import { ReferenceField } from "./ReferenceField";
import { fieldErrorsFrom } from "./reference-form-errors";
import { readReferenceBody, type FieldErrors, type FieldName, type ReferenceFormValues } from "./reference-form-values";
import type { ReferenceBody } from "./reference-mutations";

const MANAGE_PATH = "/manage/references";

interface ReferenceFormProps {
  heading: string;
  initialValues: ReferenceFormValues;
  isbnLocked: boolean;
  committed: number | null;
  submit: (values: ReferenceFormValues, body: ReferenceBody) => Promise<unknown>;
}

const FIELDS: { name: FieldName; label: string }[] = [
  { name: "isbn", label: "ISBN" },
  { name: "title", label: "Title" },
  { name: "author", label: "Author" },
  { name: "year", label: "Year" },
  { name: "publisher", label: "Publisher" },
  { name: "retailPrice", label: "Retail price (EUR)" },
  { name: "copies", label: "Copies" },
];

function describeFailure(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

export function ReferenceForm({ heading, initialValues, isbnLocked, committed, submit }: ReferenceFormProps) {
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function save(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const parsed = readReferenceBody(values);
    if ("errors" in parsed) {
      setFieldErrors(parsed.errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await submit(values, parsed.body);
      void navigate(MANAGE_PATH);
    } catch (error) {
      const serverErrors = error instanceof ApiError ? fieldErrorsFrom(error) : {};
      setFieldErrors(serverErrors);
      setFormError(Object.keys(serverErrors).length > 0 ? null : describeFailure(error));
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-xl space-y-4">
      <h1 className={pageHeading}>{heading}</h1>
      <form className="space-y-4" onSubmit={(event) => void save(event)}>
        {FIELDS.map(({ name, label }) => (
          <ReferenceField
            key={name}
            name={name}
            label={label}
            value={values[name]}
            error={fieldErrors[name]}
            readOnly={name === "isbn" && isbnLocked}
            hint={name === "copies" && committed !== null ? `(${String(committed)} held or on loan)` : undefined}
            onChange={(value) => {
              setValues({ ...values, [name]: value });
            }}
          />
        ))}
        {formError !== null && (
          <p role="alert" className="text-red-700">
            {formError}
          </p>
        )}
        <div className="flex items-center gap-4">
          <button type="submit" disabled={submitting} className={primaryButton}>
            Save
          </button>
          <Link to={MANAGE_PATH} className={textButton}>
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
