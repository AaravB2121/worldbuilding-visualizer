import { STATUS_META, type Status } from "../data/types";

export function StatusBadge({ status }: { status: Status }) {
  const m = STATUS_META[status];
  return (
    <span className="badge" style={{ color: m.color }} title={m.desc}>
      <span className="dot" />
      {m.label}
    </span>
  );
}
