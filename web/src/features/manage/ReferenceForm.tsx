import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "#src/api/api-error";
import { pageHeading, primaryButton, textButton } from "#src/components/ui-classes";
import { ReferenceFormFields } from "./ReferenceFormFields";
import { ReferencePreview } from "./ReferencePreview";
import { fieldErrorsFrom } from "./reference-form-errors";
import { readReferenceBody, type FieldErrors, type ReferenceFormValues } from "./reference-form-values";
import type { ReferenceBody } from "./reference-mutations";

const MANAGE_PATH = "/manage/references";

interface ReferenceFormProps {
  heading: string;
  initialValues: ReferenceFormValues;
  isbnLocked: boolean;
  committed: number | null;
  submit: (values: ReferenceFormValues, body: ReferenceBody) => Promise<unknown>;
}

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
    <section className="max-w-4xl space-y-8">
      <h1 className={pageHeading}>{heading}</h1>
      <div className="grid grid-cols-1 items-start gap-12 md:grid-cols-[1fr_280px]">
        <form className="space-y-8" onSubmit={(event) => void save(event)}>
          <ReferenceFormFields
            values={values}
            fieldErrors={fieldErrors}
            isbnLocked={isbnLocked}
            committed={committed}
            onChange={(name, value) => {
              setValues({ ...values, [name]: value });
            }}
          />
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
        <ReferencePreview isbn={values.isbn} title={values.title} author={values.author} />
      </div>
    </section>
  );
}
