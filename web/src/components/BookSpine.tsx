import { spineColour } from "./book-spine-colour";

interface BookSpineProps {
  isbn: string;
  className?: string;
  colour?: string | undefined;
}

export function BookSpine({ isbn, className = "h-8 w-1.5", colour }: BookSpineProps) {
  return (
    <span
      aria-hidden="true"
      data-testid="book-spine"
      className={`inline-block flex-none rounded-sm shadow-[inset_2px_0_0_rgb(0_0_0/0.18)] ${className}`}
      style={{ backgroundColor: colour ?? spineColour(isbn) }}
    />
  );
}
