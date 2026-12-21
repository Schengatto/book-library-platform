import type { RefObject } from "react";
import { secondaryButton } from "#src/components/ui-classes";

interface ImportDropZoneProps {
  file: File | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onFileChange: (file: File | null) => void;
}

const dropZone =
  "relative flex flex-1 cursor-pointer items-center gap-4 rounded-xl border border-dashed border-line-strong bg-page p-5 transition-colors duration-150 hover:border-brand-600 hover:bg-brand-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600";

export function ImportDropZone({ file, inputRef, onFileChange }: ImportDropZoneProps) {
  return (
    <div className={dropZone}>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        aria-label="CSV file"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(event) => {
          onFileChange(event.target.files?.[0] ?? null);
        }}
      />
      <span className={secondaryButton}>Choose a CSV file</span>
      <span className="font-mono text-sm text-ink-2">{file === null ? "No file chosen" : file.name}</span>
    </div>
  );
}
