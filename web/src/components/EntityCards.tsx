import { useMemo, useState, type ReactNode } from "react";
import { useStore } from "../store/store";
import { STATUS_ORDER, STATUS_META, type Entity, type EntityType, type Status } from "../data/types";
import { ENTITY_TYPE_LABELS } from "../lib/constants";
import { displayColor } from "../lib/colors";
import { clickable } from "../lib/clickable";
import { StatusBadge } from "./StatusBadge";
import { NewEntityButton } from "./NewEntityButton";

export function EntityCards({ types, groupBy, empty, actions }: { types: EntityType[]; groupBy?: "cluster" | "type"; empty: string; actions?: ReactNode }) {
  const entities = useStore((s) => s.entities);
  const select = useStore((s) => s.select);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status | "all">("all");

  const list = useMemo(() => {
    const ql = q.toLowerCase();
    return Object.values(entities)
      .filter((e) => types.includes(e.type))
      .filter((e) => status === "all" || e.status === status)
      .filter((e) =>
        !ql ||
        e.name.toLowerCase().includes(ql) ||
        (e.shortSummary ?? "").toLowerCase().includes(ql) ||
        (e.aliases ?? []).some((a) => a.toLowerCase().includes(ql)) ||
        (e.tags ?? []).some((t) => t.toLowerCase().includes(ql)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [entities, types, q, status]);

  const groups = useMemo(() => {
    if (!groupBy) return { "": list };
    const g: Record<string, Entity[]> = {};
    for (const e of list) {
      const key = groupBy === "type" ? ENTITY_TYPE_LABELS[e.type] : e.visualMetadata?.cluster || "Ungrouped";
      (g[key] ??= []).push(e);
    }
    return g;
  }, [list, groupBy]);
  const filtering = q !== "" || status !== "all";

  return (
    <div>
      <div className="toolbar">
        <input type="search" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value as Status | "all")}>
          <option value="all">All statuses</option>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
        </select>
        <span className="faint mono" style={{ fontSize: 11 }}>{list.length} shown</span>
        <span className="ws-actions" style={{ marginLeft: "auto" }}>{actions}<NewEntityButton types={types} /></span>
      </div>

      {list.length === 0 && <p className="empty">{filtering ? "Nothing matches this filter." : empty}</p>}

      <div className="grid">
        {Object.entries(groups).map(([cluster, items]) => (
          <Group key={cluster} cluster={cluster} items={items} onSelect={(id) => select(id)} />
        ))}
      </div>
    </div>
  );
}

function Group({ cluster, items, onSelect }: { cluster: string; items: Entity[]; onSelect: (id: string) => void }) {
  const highlight = useStore((s) => s.highlightChanges);
  const baseline = useStore((s) => s.lastCheckpointAt);
  return (
    <>
      {cluster && <div className="group-label">{cluster}</div>}
      {items.map((e) => {
        const changed = highlight && baseline != null && e.updatedAt > baseline;
        return (
          <div key={e.id} className={"card" + (changed ? " changed" : "")} style={{ borderLeftColor: displayColor(e.visualMetadata?.color) }} {...clickable(() => onSelect(e.id))}>
            {changed && <span className="changed-dot" title="Changed since the last checkpoint" />}
            <div className="role">{ENTITY_TYPE_LABELS[e.type]}</div>
            <h3>{e.name}</h3>
            {e.shortSummary && <p>{e.shortSummary}</p>}
            <div className="card-foot">
              <StatusBadge status={e.status} />
              {(e.tags ?? []).slice(0, 3).map((t) => <span key={t} className="tag">{t}</span>)}
            </div>
          </div>
        );
      })}
    </>
  );
}
