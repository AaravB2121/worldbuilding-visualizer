import type { ProjectData, Entity } from "../data/types";

// A basic, readable structured diff between two project snapshots. Because the
// world is structured data (not prose), we can say exactly what changed.

export interface EntityRef { id: string; name: string; type: string }
export interface EntityChange { id: string; name: string; changes: string[] }

export interface ProjectDiff {
  added: EntityRef[];
  removed: EntityRef[];
  changed: EntityChange[];
  relAdded: number;
  relRemoved: number;
  eventAdded: number;
  eventRemoved: number;
  relChanged: number;
  eventChanged: number;
  other: string[];
  total: number;
}

function short(v: unknown): string {
  const s = typeof v === "string" ? v : Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v);
  return s.length > 40 ? s.slice(0, 40) + "…" : s;
}

function entityChanges(a: Entity, b: Entity): string[] {
  const out: string[] = [];
  const scalars: (keyof Entity)[] = ["name", "status", "shortSummary", "fullDescription", "publicKnowledge", "secretKnowledge", "privateNotes"];
  for (const f of scalars) {
    const av = (a[f] ?? "") as unknown;
    const bv = (b[f] ?? "") as unknown;
    if (av !== bv) {
      if (f === "name" || f === "status") out.push(`${f}: “${short(av)}” → “${short(bv)}”`);
      else out.push(`${f} edited`);
    }
  }
  for (const f of ["aliases", "tags", "sourceReferences"] as (keyof Entity)[]) {
    if (JSON.stringify(a[f] ?? []) !== JSON.stringify(b[f] ?? [])) out.push(`${f === "sourceReferences" ? "sources" : f} changed`);
  }
  if ((a.sourceText ?? "") !== (b.sourceText ?? "")) out.push("text edited");
  if (a.type !== b.type) out.push(`type: ${a.type} → ${b.type}`);
  if (a.visualMetadata?.cluster !== b.visualMetadata?.cluster) out.push(`group: “${a.visualMetadata?.cluster ?? ""}” → “${b.visualMetadata?.cluster ?? ""}”`);
  if (a.visualMetadata?.color !== b.visualMetadata?.color) out.push("color changed");
  const af = a.fields ?? {};
  const bf = b.fields ?? {};
  for (const k of new Set([...Object.keys(af), ...Object.keys(bf)])) {
    if (JSON.stringify(af[k]) !== JSON.stringify(bf[k])) out.push(`field “${k}” changed`);
  }
  return out;
}

export function diffProjects(oldP: ProjectData, newP: ProjectData): ProjectDiff {
  const oldE = new Map((oldP.entities ?? []).map((e) => [e.id, e] as const));
  const newE = new Map((newP.entities ?? []).map((e) => [e.id, e] as const));

  const added: EntityRef[] = [];
  const removed: EntityRef[] = [];
  const changed: EntityChange[] = [];

  for (const [id, e] of newE) if (!oldE.has(id)) added.push({ id, name: e.name, type: e.type });
  for (const [id, e] of oldE) if (!newE.has(id)) removed.push({ id, name: e.name, type: e.type });
  for (const [id, e] of newE) {
    const o = oldE.get(id);
    if (o) {
      const ch = entityChanges(o, e);
      if (ch.length) changed.push({ id, name: e.name, changes: ch });
    }
  }

  const countDelta = (oldIds: string[], newIds: string[]) => {
    const os = new Set(oldIds), ns = new Set(newIds);
    let a = 0, r = 0;
    for (const id of ns) if (!os.has(id)) a++;
    for (const id of os) if (!ns.has(id)) r++;
    return [a, r] as const;
  };
  const [relAdded, relRemoved] = countDelta((oldP.relationships ?? []).map((r) => r.id), (newP.relationships ?? []).map((r) => r.id));
  const [eventAdded, eventRemoved] = countDelta((oldP.events ?? []).map((e) => e.id), (newP.events ?? []).map((e) => e.id));

  // Edited links and events, which keep their ids.
  const edited = <T extends { id: string }>(a: T[], b: T[]) => {
    const before = new Map(a.map((x) => [x.id, JSON.stringify(x)] as const));
    return b.filter((x) => before.has(x.id) && before.get(x.id) !== JSON.stringify(x)).length;
  };
  const relChanged = edited(oldP.relationships ?? [], newP.relationships ?? []);
  const eventChanged = edited(oldP.events ?? [], newP.events ?? []);
  const other: string[] = [];
  if (oldP.meta.title !== newP.meta.title) other.push(`The world was renamed from “${oldP.meta.title}” to “${newP.meta.title}”.`);
  if ((oldP.meta.writing ?? "") !== (newP.meta.writing ?? "")) other.push("The Writing tab was edited.");
  if (oldP.meta.mapImage !== newP.meta.mapImage) other.push("The map image was changed.");

  const total = added.length + removed.length + changed.length + relAdded + relRemoved + eventAdded + eventRemoved + relChanged + eventChanged + other.length;
  return { added, removed, changed, relAdded, relRemoved, eventAdded, eventRemoved, relChanged, eventChanged, other, total };
}
