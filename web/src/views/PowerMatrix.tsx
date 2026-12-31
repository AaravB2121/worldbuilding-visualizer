import { useMemo, useState } from "react";
import { useStore } from "../store/store";
import { StatusBadge } from "../components/StatusBadge";
import { NewEntityButton } from "../components/NewEntityButton";
import type { Entity } from "../data/types";

const COLS: { key: string; label: string }[] = [
  { key: "source", label: "Source" },
  { key: "typicalUsers", label: "Typical Users" },
  { key: "permits", label: "Permits" },
  { key: "cost", label: "Cost" },
  { key: "limitation", label: "Limitation" },
  { key: "counter", label: "Counter" },
  { key: "legality", label: "Legality" },
  { key: "secretTruth", label: "Secret Truth" },
];

const val = (e: Entity, k: string): string => {
  const v = e.fields?.[k];
  return Array.isArray(v) ? v.join(", ") : v ?? "";
};

export function PowerMatrix() {
  const entities = useStore((s) => s.entities);
  const select = useStore((s) => s.select);
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<string>("name");

  const rows = useMemo(() => {
    const ql = q.toLowerCase();
    const list = Object.values(entities).filter((e) => e.type === "power" || e.type === "artifact");
    const filtered = list.filter((e) => !ql || e.name.toLowerCase().includes(ql) || (e.shortSummary ?? "").toLowerCase().includes(ql));
    return filtered.sort((a, b) =>
      sortKey === "name" ? a.name.localeCompare(b.name)
      : sortKey === "status" ? a.status.localeCompare(b.status)
      : val(a, sortKey).localeCompare(val(b, sortKey)),
    );
  }, [entities, q, sortKey]);

  return (
    <div>
      <div className="toolbar">
        <input type="search" placeholder="Filter powers…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="faint mono" style={{ fontSize: 11 }}>{rows.length} shown. Click a heading to sort, a name to edit.</span>
        <span style={{ marginLeft: "auto" }}><NewEntityButton types={["power", "artifact"]} /></span>
      </div>
      {rows.length === 0 && <p className="empty">{q ? "Nothing matches this filter." : "No powers yet. Magic, technology, office, money: add anything that lets someone do what others can’t, and compare what each one costs."}</p>}
      {rows.length > 0 && <div className="tbl-wrap">
        <table className="matrix">
          <thead>
            <tr>
              <th onClick={() => setSortKey("name")}>Power</th>
              <th onClick={() => setSortKey("status")}>Status</th>
              {COLS.map((c) => <th key={c.key} onClick={() => setSortKey(c.key)}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="name" onClick={() => select(e.id)}><strong>{e.name}</strong><div className="faint" style={{ fontSize: 11 }}>{e.shortSummary}</div></td>
                <td><StatusBadge status={e.status} /></td>
                {COLS.map((c) => <td key={c.key} className="muted">{val(e, c.key) || "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </div>
  );
}
