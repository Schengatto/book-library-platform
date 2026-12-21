import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { EmptyState } from "#src/components/EmptyState";
import { pageHeading } from "#src/components/ui-classes";
import { deskKeys, type DeskQuery, type DeskRowActions } from "./desk-api";
import { DeskResults } from "./DeskResults";
import { DeskSearchForm } from "./DeskSearchForm";

interface Notice {
  id: number;
  message: string;
}

export function DeskPage() {
  const [query, setQuery] = useState<DeskQuery | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const nextNoticeId = useRef(0);
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState("");

  const actions = useMemo<DeskRowActions>(
    () => ({
      onNotice: (message) => {
        setActionError("");
        nextNoticeId.current += 1;
        const notice = { id: nextNoticeId.current, message };
        setNotices((current) => [...current, notice]);
      },
      onError: (title, message) => {
        setActionError(`${title}: ${message}`);
      },
    }),
    [],
  );

  const search = (nextQuery: DeskQuery) => {
    setNotices([]);
    setActionError("");
    setQuery(nextQuery);
    void queryClient.invalidateQueries({ queryKey: deskKeys.search(nextQuery) });
  };

  return (
    <section className="space-y-6">
      <h1 className={pageHeading}>Desk</h1>
      <DeskSearchForm onSearch={search} />
      <div role="status" className="space-y-1 font-semibold text-green-800">
        {notices.map((notice) => (
          <p key={notice.id}>{notice.message}</p>
        ))}
      </div>
      {actionError === "" ? null : (
        <p role="alert" className="text-sm text-red-700">
          {actionError}
        </p>
      )}
      {query === null ? (
        <EmptyState title="Search a member or a book">
          A member email or an ISBN shows the holds to collect and the active loans.
        </EmptyState>
      ) : (
        <DeskResults query={query} actions={actions} />
      )}
    </section>
  );
}
