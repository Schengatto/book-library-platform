import type { ReactNode } from "react";
import { spineColour } from "#src/components/book-spine-colour";

interface BookCoverProps {
  isbn: string;
  title: ReactNode;
  author: ReactNode;
  className?: string;
}

const coverShadow =
  "shadow-[inset_14px_0_0_rgb(0_0_0/0.22),inset_15px_0_0_rgb(255_255_255/0.08),0_1px_2px_rgb(31_27_22/0.15),0_18px_40px_-12px_rgb(31_27_22/0.35)]";

export function BookCover({ isbn, title, author, className = "h-72 w-48 md:h-90 md:w-60" }: BookCoverProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="book-cover"
      style={{ backgroundColor: spineColour(isbn) }}
      className={`relative flex shrink-0 flex-col justify-between rounded-l rounded-r-[10px] py-7 pr-5 pl-9 text-white md:py-9 md:pr-7 md:pl-10 ${className} ${coverShadow}`}
    >
      <div className="pointer-events-none absolute inset-y-3.5 right-3.5 left-6.5 rounded-xs border border-white/30" />
      <p className="text-2xl/7 font-medium break-words">{title}</p>
      <p className="text-sm break-words">{author}</p>
    </div>
  );
}
