// The only things an AI can do to a world. Its reply is read as a list of these
// changes; anything else in the reply is ignored. There is deliberately no way to
// edit the Writing tab, a source, the author's private notes or the map image,
// and nothing is ever deleted: entries are archived instead.
import {
  RELATIONSHIP_LABELS, STATUS_META,
  type AiQuestion, type Entity, type EntityType, type Relationship, type RelationshipType, type Status, type WorldEvent,
} from "../data/types";
import type { World } from "../store/store";
import { ENTITY_TYPE_LABELS, STARTER_FIELDS, TABS, fieldLabel } from "../lib/constants";
import { PALETTE } from "../lib/colors";
import { evidence, isQuoted } from "./texts";

type Loose = Record<string, unknown>;
export interface Edit { label: string; before: string; after: string }
export interface Outcome {
  state: "applied" | "held" | "skipped";
  title: string;
  tab?: string; // where to see it
  entityId?: string;
  edits: Edit[];
  quote?: string;
  reason?: string; // why it was held or skipped
}

const str = (v: unknown): string | undefined => {
  const s = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  return s || undefined;
};
const strs = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).map(str).filter((x): x is string => !!x);
const oneOf = <T extends string>(v: unknown, known: Record<T, unknown>): T | undefined =>
  typeof v === "string" && Object.hasOwn(known, v) ? (v as T) : undefined;
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

// One change per line. Chat apps add prose and code fences around it, so
// anything that is not a JSON object on its own line is passed over.
export function parseChanges(reply: string): { changes: Loose[]; done: boolean } {
  const changes: Loose[] = [];
  let done = false;
  for (const line of reply.split("\n")) {
    const from = line.indexOf("{"), to = line.lastIndexOf("}");
    if (from < 0 || to < from) continue;
    try {
      const c = JSON.parse(line.slice(from, to + 1)) as Loose;
      if (c.op === "done") done = true;
      else if (typeof c.op === "string") changes.push(c);
    } catch { /* cut off, or not a change */ }
  }
  return { changes, done };
}

// Finds an entry by id, or by the name or alias the AI used instead.
function find(world: World, ref: unknown): Entity | undefined {
  const s = str(ref);
  if (!s) return undefined;
  if (Object.hasOwn(world.entities, s)) return world.entities[s];
  const key = slug(s);
  if (!key) return undefined;
  const all = Object.values(world.entities).filter((e) => e.type !== "sourceDoc");
  return all.find((e) => slug(e.name) === key) ?? all.find((e) => e.aliases?.some((a) => slug(a) === key));
}
const findEvent = (world: World, ref: unknown): WorldEvent | undefined => {
  const s = str(ref);
  if (!s) return undefined;
  return Object.hasOwn(world.events, s) ? world.events[s] : Object.values(world.events).find((e) => slug(e.title) === slug(s));
};

const TAB_OF: Partial<Record<EntityType, string>> = {
  character: "characters", faction: "factions", house: "factions", government: "factions", religion: "religions",
  god: "cosmology", divineForce: "cosmology", species: "species", bloodline: "species", location: "locations", region: "regions",
  power: "powers", artifact: "lore", creature: "lore", resource: "lore", theme: "lore", openQuestion: "questions", scene: "plot",
};
export const tabLabel = (id?: string) => TABS.find((t) => t.id === id)?.label ?? "";

type Result = { world: World; title: string; tab?: string; entityId?: string; edits: Edit[] } | { skip: string; title: string };

const show = (v: unknown) => (Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : "");

// New entries take their group's color, so graphs are readable from the start.
function groupColor(world: World, group: string): string {
  const members = Object.values(world.entities).filter((e) => e.visualMetadata?.cluster);
  const same = members.find((e) => e.visualMetadata?.cluster === group && e.visualMetadata.color);
  const groups = new Set(members.map((e) => e.visualMetadata?.cluster));
  return same?.visualMetadata?.color ?? PALETTE[groups.size % PALETTE.length].hex;
}

function entry(world: World, c: Loose, sourceTitle: string): Result {
  const now = Date.now();
  const found = find(world, c.id) ?? find(world, c.name);
  const name = str(c.name), type = oneOf(c.type, ENTITY_TYPE_LABELS);
  if (found?.type === "sourceDoc" || type === "sourceDoc") return { skip: "Sources are yours to manage.", title: found?.name ?? name ?? "Source" };
  if (!found && (!name || !type)) return { skip: "It did not say what this is.", title: name ?? str(c.id) ?? "Unnamed entry" };

  const old: Entity = found ?? {
    id: slug(str(c.id) ?? name!) || uid(type!), type: type!, name: name!, status: "option",
    fields: Object.fromEntries((STARTER_FIELDS[type!] ?? []).map((k) => [k, ""])), createdAt: now, updatedAt: now,
  };
  const edits: Edit[] = [];
  const next: Entity = { ...old, visualMetadata: { ...old.visualMetadata }, fields: { ...old.fields } };
  const note = (label: string, before: unknown, after: unknown) => {
    if (show(before) === show(after)) return false;
    edits.push({ label, before: show(before), after: show(after) });
    return true;
  };
  const text = (label: string, key: "shortSummary" | "fullDescription" | "publicKnowledge" | "secretKnowledge", v: unknown) => {
    const s = str(v);
    if (s && note(label, old[key], s)) next[key] = s;
  };

  if (found && name && note("name", old.name, name)) {
    next.name = name;
    next.aliases = [...new Set([...(old.aliases ?? []), old.name])]; // older text still uses it
  }
  if (found && type && note("type", ENTITY_TYPE_LABELS[old.type], ENTITY_TYPE_LABELS[type])) next.type = type;
  const status = oneOf<Status>(c.status, STATUS_META);
  if (status && (found ? note("status", STATUS_META[old.status].label, STATUS_META[status].label) : true)) next.status = status;
  text("summary", "shortSummary", c.summary);
  text("description", "fullDescription", c.description);
  text("what the world believes", "publicKnowledge", c.worldBelieves);
  text("the hidden truth", "secretKnowledge", c.hiddenTruth);
  const group = str(c.group);
  if (group && note("group", old.visualMetadata?.cluster, group)) {
    next.visualMetadata!.cluster = group;
    next.visualMetadata!.color ??= groupColor(world, group);
  }
  for (const [key, label] of [["aliases", "also known as"], ["tags", "tags"]] as const) {
    const all = [...new Set([...(next[key] ?? []), ...strs(c[key])])].filter((a) => a !== next.name);
    if (strs(c[key]).length && note(label, old[key], all)) next[key] = all;
  }
  if (typeof c.details === "object" && c.details !== null) {
    for (const [raw, v] of Object.entries(c.details as Loose)) {
      const value = Array.isArray(v) ? strs(v).join(", ") : str(v);
      if (!value) continue;
      const key = Object.keys(next.fields!).find((k) => k === raw || fieldLabel(k) === fieldLabel(raw)) ?? raw.trim();
      if (key && note(fieldLabel(key), old.fields?.[key], value)) next.fields![key] = value;
    }
  }
  if (found && !edits.length) return { skip: "Already recorded.", title: old.name };

  const quote = str(c.quote);
  if (quote && !old.sourceReferences?.some((r) => r.excerpt === quote)) {
    next.sourceReferences = [...(old.sourceReferences ?? []), { sourceFile: sourceTitle, excerpt: quote }];
  }
  if (Object.hasOwn(world.entities, next.id) && !found) next.id = uid(next.type);
  next.updatedAt = now;
  return {
    world: { ...world, entities: { ...world.entities, [next.id]: next } },
    title: found ? next.name : `New ${ENTITY_TYPE_LABELS[next.type].toLowerCase()}: ${next.name}`,
    tab: TAB_OF[next.type], entityId: next.id, edits,
  };
}

function link(world: World, c: Loose): Result {
  const a = find(world, c.from), b = find(world, c.to);
  const title = `${a?.name ?? str(c.from) ?? "?"} and ${b?.name ?? str(c.to) ?? "?"}`;
  if (!a || !b || a.id === b.id) return { skip: "It named someone or something that has no entry.", title };
  const type = oneOf<RelationshipType>(c.type, RELATIONSHIP_LABELS);
  const between = Object.values(world.relationships).filter((r) => (r.sourceId === a.id && r.targetId === b.id) || (r.sourceId === b.id && r.targetId === a.id));
  const place = { tab: a.type === "character" && b.type === "character" ? "relationships" : "factions", entityId: a.id };
  const named = (r?: Relationship) => (r ? [RELATIONSHIP_LABELS[r.relationshipType], r.label].filter(Boolean).join(": ") : "");

  if (c.remove === true) {
    const gone = between.filter((r) => !type || r.relationshipType === type);
    if (!gone.length) return { skip: "They were not connected.", title };
    const relationships = Object.fromEntries(Object.entries(world.relationships).filter(([id]) => !gone.some((r) => r.id === id)));
    return { world: { ...world, relationships }, title, ...place, edits: gone.map((r) => ({ label: "connection", before: named(r), after: "" })) };
  }
  const old = between.find((r) => r.relationshipType === type) ?? (type === undefined ? between[0] : between.find((r) => r.relationshipType === "other"));
  const next: Relationship = {
    id: old?.id ?? uid("rel"), sourceId: a.id, targetId: b.id,
    relationshipType: type ?? old?.relationshipType ?? "other", label: str(c.label) ?? old?.label ?? "",
    direction: typeof c.mutual === "boolean" ? (c.mutual ? "mutual" : "directed") : old?.direction ?? "directed",
    status: oneOf<Status>(c.status, STATUS_META) ?? old?.status ?? "option",
  };
  if (old && next.direction === "mutual") { next.sourceId = old.sourceId; next.targetId = old.targetId; }
  if (old && JSON.stringify(old) === JSON.stringify({ ...old, ...next })) return { skip: "Already recorded.", title };
  const edits = [{ label: "connection", before: named(old), after: named(next) }];
  if (old && old.status !== next.status) edits.push({ label: "status", before: STATUS_META[old.status].label, after: STATUS_META[next.status].label });
  return { world: { ...world, relationships: { ...world.relationships, [next.id]: next } }, title, ...place, edits };
}

function event(world: World, c: Loose): Result {
  const old = findEvent(world, c.id) ?? findEvent(world, c.title);
  const title = str(c.title) ?? old?.title ?? str(c.id) ?? "Event";
  if (!old && !str(c.title)) return { skip: "It did not say what happened.", title };
  const edits: Edit[] = [];
  const ids = (label: string, before: string[] | undefined, refs: unknown): string[] | undefined => {
    if (refs === undefined) return before;
    const now = [...new Set(strs(refs).map((r) => find(world, r)?.id).filter((id): id is string => !!id))];
    const names = (l?: string[]) => (l ?? []).map((id) => world.entities[id]?.name).filter(Boolean).join(", ");
    if (names(before) !== names(now)) edits.push({ label, before: names(before), after: names(now) });
    return now;
  };
  const text = (label: string, before: string | undefined, v: unknown) => {
    const s = str(v);
    if (s && s !== before) edits.push({ label, before: before ?? "", after: s });
    return s ?? before;
  };
  const next: WorldEvent = {
    id: old?.id ?? (slug(str(c.id) ?? "") || uid("event")), relativeOrder: old?.relativeOrder ?? 0,
    kind: c.kind === "historical" || c.kind === "plot" ? c.kind : old?.kind ?? "plot",
    status: oneOf<Status>(c.status, STATUS_META) ?? old?.status ?? "option",
    title: old ? text("title", old.title, c.title)! : title,
    summary: text("summary", old?.summary, c.summary), era: text("when", old?.era, c.era), branchId: text("alternate of", old?.branchId, c.branch),
    participants: ids("who", old?.participants, c.people), factions: ids("groups", old?.factions, c.groups), locations: ids("where", old?.locations, c.places),
  };
  if (old && next.status !== old.status) edits.push({ label: "status", before: STATUS_META[old.status].label, after: STATUS_META[next.status].label });

  const order = Object.values(world.events).sort((a, b) => a.relativeOrder - b.relativeOrder);
  const was = order.findIndex((e) => e.id === next.id);
  if (was >= 0) order.splice(was, 1);
  const after = order.findIndex((e) => e.id === findEvent(world, c.after)?.id), before = order.findIndex((e) => e.id === findEvent(world, c.before)?.id);
  const at = after >= 0 ? after + 1 : before >= 0 ? before : was >= 0 ? was : order.length;
  if (was >= 0 && at !== was) edits.push({ label: "order", before: String(was + 1), after: String(at + 1) });
  if (old && !edits.length) return { skip: "Already recorded.", title };
  order.splice(at, 0, next);
  const events = Object.fromEntries(order.map((e, i) => [e.id, e.relativeOrder === i + 1 ? e : { ...e, relativeOrder: i + 1 }]));
  return { world: { ...world, events }, title: old ? next.title : `New event: ${next.title}`, tab: "timeline", edits };
}

// Two entries that turn out to be one: everything moves to `into`, and the other
// is archived with its own text intact.
function merge(world: World, c: Loose): Result {
  const from = find(world, c.from), into = find(world, c.into);
  const title = `${from?.name ?? str(c.from) ?? "?"} becomes part of ${into?.name ?? str(c.into) ?? "?"}`;
  if (!from || !into || from.id === into.id || from.type === "sourceDoc" || into.type === "sourceDoc") return { skip: "It could not tell which two entries to combine.", title };
  const now = Date.now();
  const swap = (id: string) => (id === from.id ? into.id : id);
  const seen = new Set<string>();
  const relationships = Object.fromEntries(Object.values(world.relationships).flatMap((r) => {
    const moved = { ...r, sourceId: swap(r.sourceId), targetId: swap(r.targetId) };
    const key = [moved.sourceId, moved.targetId, moved.relationshipType, moved.label].join("|");
    if (moved.sourceId === moved.targetId || seen.has(key)) return [];
    seen.add(key);
    return [[r.id, moved] as const];
  }));
  const list = (ids?: string[]) => ids && [...new Set(ids.map(swap))];
  const events = Object.fromEntries(Object.values(world.events).map((e) =>
    [e.id, { ...e, participants: list(e.participants), factions: list(e.factions), locations: list(e.locations) }]));
  const written = (e: Entity) => Object.fromEntries(Object.entries(e.fields ?? {}).filter(([, v]) => v.length > 0));
  const kept: Entity = {
    ...into, updatedAt: now,
    aliases: [...new Set([...(into.aliases ?? []), from.name, ...(from.aliases ?? [])])].filter((a) => a !== into.name),
    tags: [...new Set([...(into.tags ?? []), ...(from.tags ?? [])])],
    shortSummary: into.shortSummary || from.shortSummary, fullDescription: into.fullDescription || from.fullDescription,
    publicKnowledge: into.publicKnowledge || from.publicKnowledge, secretKnowledge: into.secretKnowledge || from.secretKnowledge,
    fields: { ...into.fields, ...written(from), ...written(into) },
    sourceReferences: [...(into.sourceReferences ?? []), ...(from.sourceReferences ?? [])],
  };
  return {
    world: { ...world, relationships, events, entities: { ...world.entities, [into.id]: kept, [from.id]: { ...from, status: "archived", updatedAt: now } } },
    title, tab: TAB_OF[into.type], entityId: into.id,
    edits: [{ label: "combined", before: `${from.name}, ${into.name}`, after: into.name }],
  };
}

export function applyOne(world: World, c: Loose, sourceTitle: string): Result {
  switch (c.op) {
    case "entry": return entry(world, c, sourceTitle);
    case "link": return link(world, c);
    case "event": return event(world, c);
    case "merge": return merge(world, c);
    default: return { skip: "This is not something an AI can do here.", title: String(c.op) };
  }
}

export interface ApplyOptions { check: boolean; sourceTitle: string; answers?: AiQuestion[] }

// Applies a whole reply. A change is only made if the sentence it cites is really
// in the author's text; otherwise it waits for the author, as everything does in
// "check first" mode.
export function applyChanges(world: World, changes: Loose[], { check, sourceTitle, answers }: ApplyOptions): { world: World; outcomes: Outcome[]; asked: number } {
  const written = evidence(world, answers);
  const outcomes: Outcome[] = [];
  let asked = 0;
  // Later changes may build on a held one, so held changes are tried on a copy.
  let preview = world;
  for (const c of changes) {
    const quote = str(c.quote);
    if (c.op === "question") {
      const text = str(c.text);
      if (!text || world.ai.questions.some((q) => slug(q.text) === slug(text))) continue;
      const question: AiQuestion = { id: uid("ask"), text, options: strs(c.options).slice(0, 5), quote };
      world = { ...world, ai: { ...world.ai, questions: [...world.ai.questions, question] } };
      asked++;
      continue;
    }
    const quoted = isQuoted(quote, written);
    const now = applyOne(world, c, sourceTitle);
    const tried = "skip" in now ? applyOne({ ...preview, ai: world.ai }, c, sourceTitle) : now;
    if ("skip" in tried) {
      outcomes.push({ state: "skipped", title: tried.title, edits: [], quote, reason: tried.skip });
      continue;
    }
    const { world: after, ...shown } = tried;
    if (check || !quoted || "skip" in now) {
      const reason = check ? "" : quoted ? "It builds on another change that is waiting." : "This wording is not in your text, so check it first.";
      world = { ...world, ai: { ...world.ai, held: [...world.ai.held, { id: uid("held"), reason, change: { ...c, sourceTitle } }] } };
      outcomes.push({ state: "held", ...shown, quote, reason });
      const onTop = applyOne(preview, c, sourceTitle);
      if (!("skip" in onTop)) preview = onTop.world;
    } else {
      world = after;
      const onTop = applyOne(preview, c, sourceTitle);
      if (!("skip" in onTop)) preview = onTop.world;
      outcomes.push({ state: "applied", ...shown, quote });
    }
  }
  return { world, outcomes, asked };
}
