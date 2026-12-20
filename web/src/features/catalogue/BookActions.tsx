import { Link } from "react-router";
import { useMe } from "#src/api/auth";
import { textButton } from "#src/components/ui-classes";
import { HoldAction } from "./HoldAction";
import type { ReferenceDetail } from "./references-api";

export function BookActions({ reference }: { reference: ReferenceDetail }) {
  const me = useMe();
  if (!me.data) {
    return null;
  }
  if (me.data.role === "MEMBER") {
    return <HoldAction reference={reference} me={me.data} />;
  }
  return (
    <div className="flex gap-4">
      <Link to={`/manage/references/${reference.id}/edit`} className={textButton}>
        Edit
      </Link>
    </div>
  );
}
