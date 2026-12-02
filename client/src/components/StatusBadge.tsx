import { STATUS_LABELS, type Status } from "../../../shared/fields.js";
import { STATUS_BADGES } from "../lib/badges";

// A status's label in its badge colors.
export default function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_BADGES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
