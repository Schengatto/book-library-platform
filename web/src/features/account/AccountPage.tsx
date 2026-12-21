import { useRef, useState } from "react";
import { useMe, type Role } from "#src/api/auth";
import { useLogOut } from "#src/components/session-hooks";
import { dangerOutlineButton, pageHeading, secondaryButton } from "#src/components/ui-classes";
import { DeleteAccountDialog } from "./DeleteAccountDialog";

const ROLE_LABELS: Record<Role, string> = { MEMBER: "Member", LIBRARIAN: "Librarian" };

export function AccountPage() {
  const me = useMe();
  const logOut = useLogOut();
  const [deleting, setDeleting] = useState(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);

  if (!me.data) {
    return null;
  }

  return (
    <section className="max-w-[720px] space-y-6">
      <h1 className={pageHeading}>Account</h1>
      <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-3">
        <dt className="text-muted">Email</dt>
        <dd>{me.data.email}</dd>
        <dt className="text-muted">Role</dt>
        <dd>{ROLE_LABELS[me.data.role]}</dd>
      </dl>
      <button type="button" onClick={logOut} className={secondaryButton}>
        Log out
      </button>
      <div className="flex items-center justify-between gap-6 border-t border-line-strong pt-6">
        <div>
          <p className="font-medium">Delete account</p>
          <p className="mt-1 text-sm text-ink-2">
            Possible only with no active holds or loans and a balance not below zero
          </p>
        </div>
        <button
          ref={deleteTriggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={deleting}
          onClick={() => {
            setDeleting(true);
          }}
          className={dangerOutlineButton}
        >
          Delete account
        </button>
      </div>
      {deleting && (
        <DeleteAccountDialog
          onClose={() => {
            setDeleting(false);
            deleteTriggerRef.current?.focus();
          }}
        />
      )}
    </section>
  );
}
