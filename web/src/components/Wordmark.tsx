interface WordmarkProps {
  subtitle?: string;
}

export function Wordmark({ subtitle }: WordmarkProps) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="h-7 w-5.5 flex-none rounded-[3px] bg-brand-600 shadow-[inset_5px_0_0_rgb(0_0_0/0.2)]" />
      <div>
        <p className="text-[17px] leading-5 font-semibold text-ink">Book Library</p>
        {subtitle !== undefined && <p className="text-[13px] leading-[18px] text-ink-2">{subtitle}</p>}
      </div>
    </div>
  );
}
