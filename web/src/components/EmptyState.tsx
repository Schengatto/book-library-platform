import type { ReactNode } from "react";
import { BookSpine } from "./BookSpine";

interface EmptyStateProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

const SPINE_STACK = [
  { isbn: "empty-state-1", className: "h-7 w-2 opacity-55" },
  { isbn: "empty-state-2", className: "h-[34px] w-2 opacity-55" },
  { isbn: "empty-state-3", className: "h-6 w-2 opacity-55" },
];

export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className="flex items-center gap-5 rounded-2xl border border-dashed border-line-strong px-6 py-7 text-ink-2">
      <div aria-hidden="true" data-testid="empty-state-spines" className="flex items-end gap-[3px]">
        {SPINE_STACK.map((spine) => (
          <BookSpine key={spine.isbn} isbn={spine.isbn} className={spine.className} />
        ))}
      </div>
      <div>
        <p className="font-medium text-ink">{title}</p>
        <p>{children}</p>
      </div>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}
