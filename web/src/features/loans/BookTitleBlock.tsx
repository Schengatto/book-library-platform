import { BookSpine } from "#src/components/BookSpine";

interface BookTitleBlockProps {
  isbn: string;
  title: string;
  author: string;
}

export function BookTitleBlock({ isbn, title, author }: BookTitleBlockProps) {
  return (
    <>
      <BookSpine isbn={isbn} />
      <div className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="text-[13px] text-ink-2">{author}</span>
      </div>
    </>
  );
}
