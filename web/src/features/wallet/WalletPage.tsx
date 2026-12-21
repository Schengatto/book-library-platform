import { useMe } from "#src/api/auth";
import { useWallet } from "#src/api/wallet";
import { formErrorMessage } from "#src/components/form-error-message";
import { pageHeading, sectionHeading } from "#src/components/ui-classes";
import { LoadMoreButton } from "./LoadMoreButton";
import { TopUpForm } from "./TopUpForm";
import { WalletCard } from "./WalletCard";
import { WalletLines } from "./WalletLines";

export const NEGATIVE_BALANCE_NOTICE = "Your balance is negative: holds are blocked until a top-up";

export function WalletPage() {
  const wallet = useWallet();
  const me = useMe();

  if (wallet.isError && !wallet.data) {
    return (
      <div role="alert" className="space-y-2 text-red-700">
        <p>{formErrorMessage(wallet.error)}</p>
        <button type="button" className="font-semibold underline" onClick={() => void wallet.refetch()}>
          Retry
        </button>
      </div>
    );
  }
  const firstPage = wallet.data?.pages[0];
  if (!firstPage || !wallet.data) {
    return <p className="text-gray-500">Loading</p>;
  }

  return (
    <section className="space-y-6">
      <h1 className={pageHeading}>Wallet</h1>
      <div className="grid items-center gap-10 md:grid-cols-[auto_1fr]">
        <WalletCard balanceCents={firstPage.balanceCents} email={me.data?.email} />
        <div className="max-w-sm space-y-4">
          {firstPage.balanceCents < 0 ? (
            <p role="status" className="font-medium text-red-700">
              {NEGATIVE_BALANCE_NOTICE}
            </p>
          ) : null}
          <TopUpForm />
        </div>
      </div>
      <h2 className={sectionHeading}>Transactions</h2>
      <WalletLines lines={wallet.data.pages.flatMap((page) => page.lines)} />
      <LoadMoreButton
        hasMore={wallet.hasNextPage}
        isLoading={wallet.isFetchingNextPage}
        onLoadMore={() => void wallet.fetchNextPage()}
      />
      {wallet.isFetchNextPageError || wallet.isRefetchError ? (
        <p role="alert" className="text-sm text-red-700">
          {formErrorMessage(wallet.error)}
        </p>
      ) : null}
    </section>
  );
}
