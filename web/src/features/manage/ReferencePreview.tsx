import { BookCover } from "#src/features/catalogue/BookCover";

interface ReferencePreviewProps {
  isbn: string;
  title: string;
  author: string;
}

function textOrPlaceholder(text: string, placeholder: string) {
  return text.trim() === "" ? <em>{placeholder}</em> : text;
}

export function ReferencePreview({ isbn, title, author }: ReferencePreviewProps) {
  return (
    <div className="space-y-3 md:sticky md:top-4">
      <p className="text-sm text-muted">Preview</p>
      <BookCover
        isbn={isbn}
        title={textOrPlaceholder(title, "Title")}
        author={textOrPlaceholder(author, "Author")}
        className="h-75 w-50"
      />
    </div>
  );
}
