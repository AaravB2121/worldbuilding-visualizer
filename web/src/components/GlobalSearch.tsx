import { useMemo, useState } from "react";
import { useStore } from "../store/store";
import { ENTITY_TYPE_LABELS } from "../lib/constants";

// Global search available from every tab — covers names, aliases, summaries,
// tags, notes, and source excerpts. Picking a result selects it (opens inspector).
export function GlobalSearch() {
  const entities = useStore((s) => s.entities);
  const select = useStore((s) => s.select);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return [];
    return Object.values(entities)
      .map((e) => {
        const hay = [
          e.name, ...(e.aliases ?? []), e.shortSummary, e.fullDescription,
          ...(e.tags ?? []), e.privateNotes, e.secretKnowledge, e.publicKnowledge,
          ...(e.sourceReferences ?? []).map((s) => s.excerpt ?? ""),
        ].join(" ").toLowerCase();
        return { e, hit: hay.includes(ql), name: e.name.toLowerCase().startsWith(ql) };
      })
      .filter((x) => x.hit)
      .sort((a, b) => Number(b.name) - Number(a.name))
      .slice(0, 12);
  }, [entities, q]);

  return (
    <div style={{ position: "relative", minWidth: 220 }}>
      <input
        type="search"
        placeholder="Search the world…"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && results.length > 0 && (
        <div style={{
          position: "absolute", top: "110%", left: 0, right: 0, zIndex: 50,
          background: "var(--panel)", border: "1px solid var(--line2)", borderRadius: 10,
          maxHeight: 340, overflow: "auto", boxShadow: "0 20px 40px rgba(0,0,0,.5)",
        }}>
          {results.map(({ e }) => (
            <div
              key={e.id}
              onMouseDown={() => { select(e.id); setQ(""); setOpen(false); }}
              style={{ padding: "8px 12px", borderBottom: "1px solid var(--line)", cursor: "pointer", display: "flex", justifyContent: "space-between", gap: 10 }}
            >
              <span>{e.name}</span>
              <span className="mono faint" style={{ fontSize: 10 }}>{ENTITY_TYPE_LABELS[e.type]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
