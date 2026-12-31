import { useMemo, useState, type CSSProperties } from "react";
import { useStore } from "../store/store";
import { STATUS_META, STATUS_ORDER, type Entity, type EntityType, type Status, type WorldEvent } from "../data/types";
import { StatusBadge } from "../components/StatusBadge";

type Mode = "all" | WorldEvent["kind"];
const MODES: Record<Mode, string> = { all: "Everything", historical: "History", plot: "Plot" };

const LINKS: { key: "participants" | "factions" | "locations"; label: string; types: EntityType[] }[] = [
  { key: "participants", label: "Who", types: ["character", "god", "creature"] },
  { key: "factions", label: "Groups", types: ["faction", "house", "government", "religion", "species", "bloodline"] },
  { key: "locations", label: "Where", types: ["location", "region"] },
];

const linkedIds = (e: WorldEvent) => LINKS.flatMap((l) => e[l.key] ?? []);

export function Timeline() {
  const events = useStore((s) => s.events);
  const entities = useStore((s) => s.entities);
  const newEvent = useStore((s) => s.newEvent);
  const [mode, setMode] = useState<Mode>("all");
  const [featuring, setFeaturing] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const featurable = useMemo(() => {
    const ids = new Set(Object.values(events).flatMap(linkedIds));
    return [...ids].map((id) => entities[id]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  }, [events, entities]);

  const list = useMemo(() => Object.values(events)
    .filter((e) => (mode === "all" || e.kind === mode) && (!featuring || linkedIds(e).includes(featuring)))
    .sort((a, b) => a.relativeOrder - b.relativeOrder), [events, mode, featuring]);

  const filtered = mode !== "all" || featuring !== "";

  return (
    <div>
      <div className="toolbar">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <button key={m} className={"btn" + (mode === m ? " primary" : "")} aria-pressed={mode === m} onClick={() => setMode(m)}>{MODES[m]}</button>
        ))}
        <select aria-label="Only events with" value={featuring} onChange={(e) => setFeaturing(e.target.value)}>
          <option value="">With anyone</option>
          {featurable.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button className="btn primary" style={{ marginLeft: "auto" }}
          onClick={() => { setFeaturing(""); setOpenId(newEvent(mode === "historical" ? "historical" : "plot")); }}>
          + New event
        </button>
      </div>

      {list.length === 0 && (
        <p className="empty">{filtered ? "No events match this filter." : "No events yet. Put them in order; exact dates are optional."}</p>
      )}

      <div className="tl">
        {list.map((e) => {
          const open = openId === e.id;
          return (
            <div key={e.id} className="tl-item" style={{ "--c": STATUS_META[e.status].color } as CSSProperties}>
              <div className="tl-top">
                <span className="tl-era">{[e.era, e.branchId && `version of “${e.branchId}”`].filter(Boolean).join(" · ") || "Undated"}</span>
                <StatusBadge status={e.status} />
              </div>
              <h4>{e.title}</h4>
              {!open && e.summary && <p className="muted">{e.summary}</p>}
              <button className="btn" aria-expanded={open} onClick={() => setOpenId(open ? null : e.id)}>{open ? "Done" : "Edit"}</button>
              {open && <EventEditor event={e} reorder={!filtered} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EventEditor({ event: e, reorder }: { event: WorldEvent; reorder: boolean }) {
  const entities = useStore((s) => s.entities);
  const upsert = useStore((s) => s.upsertEvent);
  const move = useStore((s) => s.moveEvent);
  const remove = useStore((s) => s.deleteEvent);
  const select = useStore((s) => s.select);
  const set = (patch: Partial<WorldEvent>) => upsert({ ...e, ...patch });
  const names = useMemo(() => Object.values(entities).sort((a, b) => a.name.localeCompare(b.name)), [entities]);

  return (
    <div className="panel event-editor">
      <label className="field wide"><span>Title</span><input autoFocus value={e.title} onChange={(x) => set({ title: x.target.value })} /></label>
      <label className="field wide"><span>What happens</span><textarea value={e.summary ?? ""} onChange={(x) => set({ summary: x.target.value })} /></label>
      <label className="field"><span>When</span><input value={e.era ?? ""} placeholder="Year 12, Act I, long ago…" onChange={(x) => set({ era: x.target.value })} /></label>
      <label className="field"><span>Alternate version of</span><input value={e.branchId ?? ""} placeholder="Same name on each version" onChange={(x) => set({ branchId: x.target.value || undefined })} /></label>
      <label className="field"><span>Part of</span>
        <select value={e.kind} onChange={(x) => set({ kind: x.target.value as WorldEvent["kind"] })}>
          <option value="plot">Plot</option><option value="historical">History</option>
        </select>
      </label>
      <label className="field"><span>Status</span>
        <select value={e.status} onChange={(x) => set({ status: x.target.value as Status })}>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
        </select>
      </label>
      {LINKS.map((l) => (
        <div className="field wide" key={l.key}>
          <span>{l.label}</span>
          <div className="chips">
            {(e[l.key] ?? []).map((id) => entities[id] && (
              <span key={id} className="tag">
                <button className="plain linkish" onClick={() => select(id)}>{entities[id].name}</button>{" "}
                <button className="plain" aria-label={`Remove ${entities[id].name}`} onClick={() => set({ [l.key]: e[l.key]!.filter((x) => x !== id) })}>✕</button>
              </span>
            ))}
            <Adder options={names.filter((x) => l.types.includes(x.type) && !e[l.key]?.includes(x.id))} onAdd={(id) => set({ [l.key]: [...(e[l.key] ?? []), id] })} />
          </div>
        </div>
      ))}
      <div className="ws-actions wide">
        <button className="btn" disabled={!reorder} title={reorder ? "" : "Show everything to reorder"} onClick={() => move(e.id, -1)}>Move earlier</button>
        <button className="btn" disabled={!reorder} title={reorder ? "" : "Show everything to reorder"} onClick={() => move(e.id, 1)}>Move later</button>
        <button className="btn danger" onClick={() => { if (confirm(`Delete “${e.title}”?`)) remove(e.id); }}>Delete</button>
      </div>
    </div>
  );
}

function Adder({ options, onAdd }: { options: Entity[]; onAdd: (id: string) => void }) {
  if (!options.length) return null;
  return (
    <select aria-label="Add" value="" onChange={(e) => onAdd(e.target.value)}>
      <option value="" disabled>+ add…</option>
      {options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
}
