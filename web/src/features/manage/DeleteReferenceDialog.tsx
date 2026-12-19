import type { SearchItem } from "#src/features/catalogue/references-api";
import { useDeleteReference } from "./reference-mutations";

interface DeleteReferenceDialogProps {
  reference: SearchItem;
  onClose: () => void;
}

export function DeleteReferenceDialog({ reference, onClose }: DeleteReferenceDialogProps) {
  const deleteReference = useDeleteReference();

  function confirmDelete(): void {
    deleteReference.mutate(reference.id, { onSuccess: onClose });
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="delete-reference-title" className="space-y-3 rounded border border-gray-300 bg-white p-4">
      <h2 id="delete-reference-title" className="font-semibold">
        Delete {reference.title}?
      </h2>
      <p className="text-sm text-gray-600">The reference leaves the catalogue. This cannot be undone.</p>
      {deleteReference.isError && (
        <p role="alert" className="text-red-700">
          {deleteReference.error.message}
        </p>
      )}
      <div className="flex gap-4">
        <button
          type="button"
          disabled={deleteReference.isPending}
          onClick={confirmDelete}
          className="rounded bg-red-700 px-4 py-2 text-white disabled:opacity-50"
        >
          Confirm delete
        </button>
        <button type="button" onClick={onClose} className="px-4 py-2 underline">
          Cancel
        </button>
      </div>
    </div>
  );
}
