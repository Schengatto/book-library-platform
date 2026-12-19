import { Link } from "react-router";
import { useMe } from "#src/api/auth";
import { textButton } from "#src/components/ui-classes";
import type { ReferenceDetail } from "./references-api";

export function BookActions({ reference }: { reference: ReferenceDetail }) {
  const me = useMe();
  if (me.data?.role !== "LIBRARIAN") {
    return null;
  }
  return (
    <div className="flex gap-4">
      <Link to={`/manage/references/${reference.id}/edit`} className={textButton}>
        Edit
      </Link>
    </div>
  );
}
