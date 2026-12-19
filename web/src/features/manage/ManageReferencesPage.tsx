import { useState } from "react";
import { Link } from "react-router";
import { dangerTextButton, pageHeading, primaryButton, textButton } from "#src/components/ui-classes";
import { ReferenceSearch } from "#src/features/catalogue/ReferenceSearch";
import type { SearchItem } from "#src/features/catalogue/references-api";
import { DeleteReferenceDialog } from "./DeleteReferenceDialog";

export function ManageReferencesPage() {
  const [referenceToDelete, setReferenceToDelete] = useState<SearchItem | null>(null);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className={pageHeading}>Manage references</h1>
        <Link to="/manage/references/new" className={primaryButton}>
          Add reference
        </Link>
      </div>
      {referenceToDelete !== null && (
        <DeleteReferenceDialog
          key={referenceToDelete.id}
          reference={referenceToDelete}
          onClose={() => {
            setReferenceToDelete(null);
          }}
        />
      )}
      <ReferenceSearch
        renderRowActions={(item) => (
          <>
            <Link to={`/manage/references/${item.id}/edit`} className={textButton}>
              Edit
            </Link>
            <button
              type="button"
              className={dangerTextButton}
              onClick={() => {
                setReferenceToDelete(item);
              }}
            >
              Delete
            </button>
          </>
        )}
      />
    </section>
  );
}
