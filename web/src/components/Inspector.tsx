import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store/store";
import {
  RELATIONSHIP_LABELS, SOURCE_KINDS, STATUS_META, STATUS_ORDER,
  type Entity, type EntityType, type Relationship, type RelationshipType, type SourceReference, type Status,
} from "../data/types";
import { ENTITY_TYPE_LABELS, STARTER_FIELDS, fieldLabel } from "../lib/constants";
import { PALETTE } from "../lib/colors";

export function Inspector({ onClose }: { onClose: () => void }) {
  const e = useStore((s) => (s.selectedId ? s.entities[s.selectedId] : undefined));
  return (
    <aside className="inspector" aria-label="Details">
      <div className="insp-head">
        <span className="eyebrow">{e ? ENTITY_TYPE_LABELS[e.type] : "Details"}</span>
        <button className="btn" onClick={onClose} aria-label="Close details">✕</button>
      </div>
      {e ? <EntityEditor key={e.id} e={e} /> : <div className="insp-body"><p className="empty">Pick anything to read or edit it here.</p></div>}
    </aside>
  );
}

function EntityEditor({ e }: { e: Entity }) {
  const entities = useStore((s) => s.entities);
  const patch = useStore((s) => s.patchEntity);
  const remove = useStore((s) => s.deleteEntity);
  const set = (p: Partial<Entity>) => patch(e.id, p);
  const setVisual = (p: Partial<NonNullable<Entity["visualMetadata"]>>) => set({ visualMetadata: { ...e.visualMetadata, ...p } });
  const setField = (k: string, v: string) => set({ fields: { ...e.fields, [k]: v } });

  const clusters = useMemo(
    () => [...new Set(Object.values(entities).map((x) => x.visualMetadata?.cluster))].filter((c): c is string => !!c).sort(),
    [entities],
  );
  // Changing the type swaps empty prompts for the new type's; anything written stays.
  const setType = (type: EntityType) => {
    const written = Object.entries(e.fields ?? {}).filter(([, v]) => v.length > 0);
    set({ type, fields: { ...Object.fromEntries((STARTER_FIELDS[type] ?? []).map((k) => [k, ""])), ...Object.fromEntries(written) } });
  };
  const area = (label: string, key: "shortSummary" | "fullDescription" | "publicKnowledge" | "secretKnowledge" | "privateNotes") => (
    <label className="field"><span>{label}</span><textarea value={e[key] ?? ""} onChange={(ev) => set({ [key]: ev.target.value })} /></label>
  );

  return (
    <div className="insp-body">
      <label className="field"><span>Name</span><input value={e.name} onChange={(ev) => set({ name: ev.target.value })} /></label>
      <div className="pair">
        <label className="field"><span>Type</span>
          <select value={e.type} onChange={(ev) => setType(ev.target.value as EntityType)}>
            {Object.entries(ENTITY_TYPE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label className="field"><span>Status</span>
          <select value={e.status} title={STATUS_META[e.status].desc} onChange={(ev) => set({ status: ev.target.value as Status })}>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
        </label>
      </div>
      {area("Short summary", "shortSummary")}
      <label className="field"><span>Group</span>
        <input list="groups" value={e.visualMetadata?.cluster ?? ""} placeholder="A family, a storyline, a place…" onChange={(ev) => setVisual({ cluster: ev.target.value || undefined })} />
        <datalist id="groups">{clusters.map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <div className="field"><span>Color</span>
        <div className="swatches">
          {PALETTE.map((c) => {
            const on = e.visualMetadata?.color === c.hex;
            return <button key={c.hex} aria-label={c.name} title={c.name} aria-pressed={on} style={{ background: c.hex }} onClick={() => setVisual({ color: on ? undefined : c.hex })} />;
          })}
        </div>
      </div>
      {area("Description", "fullDescription")}
      {e.type === "sourceDoc" && (
        <label className="field"><span>Text of this source</span>
          <textarea rows={12} value={e.sourceText ?? ""} placeholder="Paste the text here, or use Add files on the Sources tab" onChange={(ev) => set({ sourceText: ev.target.value })} />
        </label>
      )}
      <ListInput label="Also known as" value={e.aliases} onChange={(aliases) => set({ aliases })} />
      <ListInput label="Tags" value={e.tags} onChange={(tags) => set({ tags })} />

      <div className="insp-section">
        <h4>Details</h4>
        {Object.entries(e.fields ?? {}).map(([k, v]) => (
          <div className="field" key={k}>
            <div className="field-head">
              <span>{fieldLabel(k)}</span>
              <button className="plain" aria-label={`Remove ${fieldLabel(k)}`} title="Remove this detail"
                onClick={() => { if (!v.length || confirm(`Remove “${fieldLabel(k)}” and what it says?`)) set({ fields: Object.fromEntries(Object.entries(e.fields ?? {}).filter(([x]) => x !== k)) }); }}>✕</button>
            </div>
            <textarea aria-label={fieldLabel(k)} value={Array.isArray(v) ? v.join(", ") : v} onChange={(ev) => setField(k, ev.target.value)} />
          </div>
        ))}
        <AddField onAdd={(k) => { if (!(k in (e.fields ?? {}))) setField(k, ""); }} />
      </div>

      <div className="insp-section">
        <h4>Who knows what</h4>
        {area("What the world believes", "publicKnowledge")}
        {area("The hidden truth", "secretKnowledge")}
        {area("Notes to yourself", "privateNotes")}
      </div>

      <Relationships e={e} />
      <AppearsIn e={e} />
      <Sources refs={e.sourceReferences ?? []} onChange={(sourceReferences) => set({ sourceReferences })} />

      <div className="insp-section ws-actions">
        {e.status !== "archived" && <button className="btn" onClick={() => set({ status: "archived" })}>Archive</button>}
        <button className="btn danger" onClick={() => { if (confirm(`Delete “${e.name}” and its relationships?`)) remove(e.id); }}>Delete</button>
      </div>
    </div>
  );
}

// Keeps what is typed as typed, so commas and spaces do not jump around.
function ListInput({ label, value, onChange }: { label: string; value?: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState((value ?? []).join(", "));
  const parse = (t: string) => t.split(",").map((x) => x.trim()).filter(Boolean);
  const stored = JSON.stringify(value ?? []);
  useEffect(() => { // undo, or a change from elsewhere
    setDraft((d) => (JSON.stringify(parse(d)) === stored ? d : (JSON.parse(stored) as string[]).join(", ")));
  }, [stored]);
  return (
    <label className="field"><span>{label}</span>
      <input value={draft} placeholder="separated by commas" onChange={(ev) => { setDraft(ev.target.value); onChange(parse(ev.target.value)); }} />
    </label>
  );
}

function AddField({ onAdd }: { onAdd: (key: string) => void }) {
  const [k, setK] = useState("");
  return (
    <form className="inline" onSubmit={(ev) => { ev.preventDefault(); if (k.trim()) { onAdd(k.trim()); setK(""); } }}>
      <input value={k} aria-label="New detail" placeholder="Add your own detail" onChange={(ev) => setK(ev.target.value)} />
      <button className="btn" disabled={!k.trim()}>Add</button>
    </form>
  );
}

function Relationships({ e }: { e: Entity }) {
  const entities = useStore((s) => s.entities);
  const relationships = useStore((s) => s.relationships);
  const add = useStore((s) => s.addRelationship);
  const upsert = useStore((s) => s.upsertRelationship);
  const remove = useStore((s) => s.deleteRelationships);
  const select = useStore((s) => s.select);

  const mine = Object.values(relationships).filter((r) => r.sourceId === e.id || r.targetId === e.id);
  const others = useMemo(() => Object.values(entities).filter((x) => x.id !== e.id).sort((a, b) => a.name.localeCompare(b.name)), [entities, e.id]);

  const row = (r: Relationship) => {
    const out = r.sourceId === e.id;
    const otherId = out ? r.targetId : r.sourceId;
    const direction = r.direction === "mutual" ? "mutual" : out ? "out" : "in";
    const setDirection = (d: string) => upsert({
      ...r, direction: d === "mutual" ? "mutual" : "directed",
      ...(d === "out" ? { sourceId: e.id, targetId: otherId } : d === "in" ? { sourceId: otherId, targetId: e.id } : {}),
    });
    return (
      <div className="rel-edit" key={r.id}>
        <div>
          <select aria-label="Direction" value={direction} onChange={(ev) => setDirection(ev.target.value)} style={{ width: "auto" }}>
            <option value="out">to</option><option value="in">from</option><option value="mutual">both ways</option>
          </select>
          <button className="plain linkish" style={{ flex: 1, textAlign: "left" }} onClick={() => select(otherId)}>{entities[otherId]?.name}</button>
          <button className="plain" aria-label="Remove relationship" onClick={() => remove([r.id])}>✕</button>
        </div>
        <div>
          <select aria-label="Kind of relationship" value={r.relationshipType} onChange={(ev) => upsert({ ...r, relationshipType: ev.target.value as RelationshipType })}>
            {Object.entries(RELATIONSHIP_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <select aria-label="Status" value={r.status} onChange={(ev) => upsert({ ...r, status: ev.target.value as Status })}>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
        </div>
        <input aria-label="In your words" value={r.label ?? ""} placeholder="In your words: owes her a boat" onChange={(ev) => upsert({ ...r, label: ev.target.value })} />
      </div>
    );
  };

  return (
    <div className="insp-section">
      <h4>Relationships</h4>
      {mine.map(row)}
      <select aria-label="Connect to" value="" style={{ marginTop: 10 }} disabled={!others.length} onChange={(ev) => add(e.id, ev.target.value)}>
        <option value="" disabled>{others.length ? "+ Connect to…" : "Add another entry to connect to"}</option>
        {others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    </div>
  );
}

function AppearsIn({ e }: { e: Entity }) {
  const entities = useStore((s) => s.entities);
  const events = useStore((s) => s.events);
  const select = useStore((s) => s.select);

  const inEvents = Object.values(events).filter((ev) => [...(ev.participants ?? []), ...(ev.locations ?? []), ...(ev.factions ?? [])].includes(e.id));
  const scenes = useMemo(() => { // scenes name people and places in plain text
    const names = [e.name, ...(e.aliases ?? [])].map((s) => s.toLowerCase()).filter((s) => s.length > 2);
    return Object.values(entities).filter((x) => {
      if (x.type !== "scene" || x.id === e.id) return false;
      const said = [x.fields?.pov, x.fields?.location, x.fields?.charactersPresent].flat().join(" ").toLowerCase();
      return names.some((n) => said.includes(n));
    });
  }, [e, entities]);

  if (!inEvents.length && !scenes.length) return null;
  return (
    <div className="insp-section">
      <h4>Appears in</h4>
      {scenes.map((s) => <div className="rel-row" key={s.id}><span className="faint mono">scene</span><button className="plain linkish" onClick={() => select(s.id)}>{s.name}</button></div>)}
      {inEvents.map((ev) => <div className="rel-row" key={ev.id}><span className="faint mono">event</span><span>{ev.title}</span></div>)}
    </div>
  );
}

function Sources({ refs, onChange }: { refs: SourceReference[]; onChange: (r: SourceReference[]) => void }) {
  const update = (i: number, p: Partial<SourceReference>) => onChange(refs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div className="insp-section">
      <h4>Where it came from</h4>
      {refs.map((s, i) => (
        <div key={i} className="rel-edit">
          <div>
            <input aria-label="Source" value={s.sourceFile} placeholder="Notebook, file, book…" onChange={(ev) => update(i, { sourceFile: ev.target.value })} />
            <button className="plain" aria-label="Remove source" onClick={() => onChange(refs.filter((_, j) => j !== i))}>✕</button>
          </div>
          <div>
            <input aria-label="Page or section" value={s.page ?? ""} placeholder="page or section" onChange={(ev) => update(i, { page: ev.target.value })} />
            <select aria-label="Kind of source" value={s.kind ?? ""} onChange={(ev) => update(i, { kind: ev.target.value || undefined })}>
              <option value="">kind…</option>
              {[...new Set([...SOURCE_KINDS, ...(s.kind ? [s.kind] : [])])].map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <textarea aria-label="Original wording" value={s.excerpt ?? ""} placeholder="Original wording" onChange={(ev) => update(i, { excerpt: ev.target.value })} />
        </div>
      ))}
      <button className="btn" style={{ marginTop: 10 }} onClick={() => onChange([...refs, { sourceFile: "" }])}>+ Add a source</button>
    </div>
  );
}
