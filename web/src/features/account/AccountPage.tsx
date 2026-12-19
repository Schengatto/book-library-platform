import { useRef, useState } from "react";
import { useMe, type Role } from "#src/api/auth";
import { useLogOut } from "#src/components/session-hooks";
import { dangerButton, pageHeading, roomyCard, secondaryButton } from "#src/components/ui-classes";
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
    <section className={`mx-auto max-w-lg space-y-4 ${roomyCard}`}>
      <h1 className={pageHeading}>Account</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="font-semibold">Email</dt>
        <dd>{me.data.email}</dd>
        <dt className="font-semibold">Role</dt>
        <dd>{ROLE_LABELS[me.data.role]}</dd>
      </dl>
      <div className="flex items-center gap-4">
        <button type="button" onClick={logOut} className={secondaryButton}>
          Log out
        </button>
        <button
          ref={deleteTriggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={deleting}
          onClick={() => {
            setDeleting(true);
          }}
          className={dangerButton}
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
