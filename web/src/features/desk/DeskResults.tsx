import type { ReactNode } from "react";
import { ApiError } from "#src/api/api-error";
import { formErrorMessage } from "#src/components/form-error-message";
import { secondaryButton, sectionHeading } from "#src/components/ui-classes";
import type { DeskBorrowing } from "#src/features/circulation/circulation-api";
import { useDeskSearch, type DeskQuery, type DeskRowActions } from "./desk-api";
import { DeskHoldRow } from "./DeskHoldRow";
import { DeskLoanRow } from "./DeskLoanRow";

interface DeskSectionProps {
  title: string;
  items: DeskBorrowing[];
  render: (item: DeskBorrowing) => ReactNode;
}

function DeskSection({ title, items, render }: DeskSectionProps) {
  const headingId = `${title.toLowerCase().replaceAll(" ", "-")}-heading`;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className={sectionHeading}>
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="text-gray-600">None</p>
      ) : (
        <ul className="divide-y divide-line">{items.map(render)}</ul>
      )}
    </section>
  );
}

const FIRST_CLIENT_ERROR_STATUS = 400;
const FIRST_SERVER_ERROR_STATUS = 500;

function isClientError(error: unknown): boolean {
  return (
    error instanceof ApiError && error.status >= FIRST_CLIENT_ERROR_STATUS && error.status < FIRST_SERVER_ERROR_STATUS
  );
}

interface DeskResultsProps {
  query: DeskQuery;
  actions: DeskRowActions;
}

export function DeskResults({ query, actions }: DeskResultsProps) {
  const desk = useDeskSearch(query);

  if (desk.isError && !desk.data) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-red-700">{formErrorMessage(desk.error)}</p>
        {isClientError(desk.error) ? null : (
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              void desk.refetch();
            }}
          >
            Retry
          </button>
        )}
      </div>
    );
  }
  if (!desk.data) {
    return (
      <p role="status" className="text-gray-500">
        Loading
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {desk.isError ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(desk.error)}
        </p>
      ) : null}
      <DeskSection
        title="Holds to collect"
        items={desk.data.holds}
        render={(hold) => <DeskHoldRow key={hold.id} hold={hold} actions={actions} />}
      />
      <DeskSection
        title="Active loans"
        items={desk.data.loans}
        render={(loan) => <DeskLoanRow key={loan.id} loan={loan} actions={actions} />}
      />
    </div>
  );
}
