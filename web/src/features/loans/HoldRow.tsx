import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ME_QUERY_KEY } from "#src/api/auth";
import { businessErrorMessage } from "#src/api/business-error-messages";
import { formatBrusselsDateTime } from "#src/components/format-date";
import { dangerTextButton } from "#src/components/ui-classes";
import { referencesKeys } from "#src/features/catalogue/references-api";
import { borrowingsKeys, cancelHold, type BorrowingView } from "#src/features/circulation/circulation-api";
import { BookTitleBlock } from "./BookTitleBlock";

interface HoldRowProps {
  hold: BorrowingView;
  onCancelError: (message: string) => void;
  onCancelled: () => void;
}

function useCancelHold({ hold, onCancelError, onCancelled }: HoldRowProps) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => cancelHold(hold.id),
    onSuccess: onCancelled,
    onError: (error) => {
      onCancelError(businessErrorMessage(error));
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: borrowingsKeys.all }),
        queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: referencesKeys.detail(hold.referenceId) }),
        queryClient.invalidateQueries({ queryKey: referencesKeys.searches }),
      ]),
  });
}

export function HoldRow(props: HoldRowProps) {
  const { hold } = props;
  const cancel = useCancelHold(props);

  return (
    <li className="flex items-center gap-4 px-5 py-3">
      <BookTitleBlock isbn={hold.isbn} title={hold.title} author={hold.author} />
      {hold.status === "EXPIRED" ? (
        <span className="text-sm text-ink-2">Expired</span>
      ) : (
        <>
          <span className="text-sm text-ink-2 tabular-nums">until {formatBrusselsDateTime(hold.holdExpiresAt)}</span>
          <button
            type="button"
            className={dangerTextButton}
            aria-label={`Cancel hold on ${hold.title}`}
            disabled={cancel.isPending}
            onClick={() => {
              cancel.mutate();
            }}
          >
            Cancel
          </button>
        </>
      )}
    </li>
  );
}
