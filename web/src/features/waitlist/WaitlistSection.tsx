import { businessErrorMessage } from "#src/api/business-error-messages";
import { dangerTextButton, sectionHeading } from "#src/components/ui-classes";
import { useLeaveWaitlist } from "./waitlist-api";
import type { WaitlistEntry } from "./waitlist-types";

function WaitlistRow({ entry }: { entry: WaitlistEntry }) {
  const leave = useLeaveWaitlist(entry.referenceId);

  return (
    <li className="flex flex-wrap items-center gap-4 py-3">
      <span className="font-semibold">{entry.title}</span>
      <span className="text-gray-600">{entry.author}</span>
      <span className="text-gray-600">position {entry.position}</span>
      <button
        type="button"
        className={`ml-auto ${dangerTextButton}`}
        aria-label={`Leave waitlist of ${entry.title}`}
        disabled={leave.isPending}
        onClick={() => {
          leave.mutate();
        }}
      >
        Leave
      </button>
      {leave.isError ? (
        <p role="alert" className="w-full text-sm text-red-700">
          {businessErrorMessage(leave.error)}
        </p>
      ) : null}
    </li>
  );
}

export function WaitlistSection({ entries }: { entries: WaitlistEntry[] }) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="waitlist-heading" className="space-y-2">
      <h2 id="waitlist-heading" className={sectionHeading}>
        Waitlist
      </h2>
      <ul className="divide-y divide-line">
        {entries.map((entry) => (
          <WaitlistRow key={entry.referenceId} entry={entry} />
        ))}
      </ul>
    </section>
  );
}
