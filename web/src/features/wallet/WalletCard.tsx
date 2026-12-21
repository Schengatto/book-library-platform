import { formatEuros } from "#src/components/format-euros";

interface WalletCardProps {
  balanceCents: number;
  email: string | undefined;
}

export function WalletCard({ balanceCents, email }: WalletCardProps) {
  return (
    <div className="relative flex h-[214px] w-full max-w-[340px] flex-col justify-between overflow-hidden rounded-2xl bg-brand-600 px-6 py-5 pl-8 text-white shadow-[0_1px_2px_rgb(31_27_22/0.2),0_20px_40px_-18px_rgb(31_27_22/0.5)]">
      <div aria-hidden="true" className="absolute inset-y-0 left-0 w-3.5 bg-black/20" />
      <div className="flex items-center justify-between text-sm font-medium">
        <span>Book Library</span>
        <span className="text-xs font-normal">Member card</span>
      </div>
      <p>
        <span className="block text-xs">Balance</span>
        <span className="font-mono text-4xl font-medium tabular-nums">{formatEuros(balanceCents)}</span>
      </p>
      <p className="truncate font-mono text-xs">{email}</p>
    </div>
  );
}
