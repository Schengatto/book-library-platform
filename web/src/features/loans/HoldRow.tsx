import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ME_QUERY_KEY } from "#src/api/auth";
import { businessErrorMessage } from "#src/api/business-error-messages";
import { formatBrusselsDateTime } from "#src/components/format-date";
import { dangerTextButton } from "#src/components/ui-classes";
import { referencesKeys } from "#src/features/catalogue/references-api";
import { borrowingsKeys, cancelHold, type BorrowingView } from "#src/features/circulation/circulation-api";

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
      ]),
  });
}

export function HoldRow(props: HoldRowProps) {
  const { hold } = props;
  const cancel = useCancelHold(props);

  return (
    <li className="flex items-center gap-4 py-3">
      <span className="font-semibold">{hold.title}</span>
      <span className="text-gray-600">{hold.author}</span>
      {hold.status === "EXPIRED" ? (
        <span className="ml-auto text-gray-600">Expired</span>
      ) : (
        <>
          <span className="text-gray-600">until {formatBrusselsDateTime(hold.holdExpiresAt)}</span>
          <button
            type="button"
            className={`ml-auto ${dangerTextButton}`}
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
