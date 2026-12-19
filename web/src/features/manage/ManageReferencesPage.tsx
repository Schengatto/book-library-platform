import { useState } from "react";
import { Link } from "react-router";
import { ReferenceSearch } from "#src/features/catalogue/ReferenceSearch";
import type { SearchItem } from "#src/features/catalogue/references-api";
import { DeleteReferenceDialog } from "./DeleteReferenceDialog";

export function ManageReferencesPage() {
  const [referenceToDelete, setReferenceToDelete] = useState<SearchItem | null>(null);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Manage references</h1>
        <Link to="/manage/references/new" className="rounded bg-blue-700 px-4 py-2 text-white">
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
            <Link to={`/manage/references/${item.id}/edit`} className="text-blue-700 underline">
              Edit
            </Link>
            <button
              type="button"
              className="text-red-700 underline"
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
