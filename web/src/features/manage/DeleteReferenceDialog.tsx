import { card, dangerButton, textButton } from "#src/components/ui-classes";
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
    <div role="dialog" aria-modal="true" aria-labelledby="delete-reference-title" className={`space-y-3 ${card}`}>
      <h2 id="delete-reference-title" className="text-lg font-extrabold tracking-tight text-ink">
        Delete {reference.title}?
      </h2>
      <p className="text-sm text-gray-600">The reference leaves the catalogue. This cannot be undone.</p>
      {deleteReference.isError && (
        <p role="alert" className="text-red-700">
          {deleteReference.error.message}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button type="button" disabled={deleteReference.isPending} onClick={confirmDelete} className={dangerButton}>
          Confirm delete
        </button>
        <button type="button" onClick={onClose} className={textButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}
