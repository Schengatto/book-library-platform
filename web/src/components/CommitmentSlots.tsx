interface CommitmentSlotsProps {
  used: number;
  total: number;
}

export function CommitmentSlots({ used, total }: CommitmentSlotsProps) {
  return (
    <span aria-hidden="true" className="flex items-center gap-2">
      {Array.from({ length: total }, (_, index) => (
        <i
          key={index}
          data-slot={index < used ? "used" : "free"}
          className={`h-1.5 w-7 rounded-full ${index < used ? "bg-brand-600" : "border border-line-strong bg-raised"}`}
        />
      ))}
    </span>
  );
}
