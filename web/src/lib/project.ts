import {
  RELATIONSHIP_LABELS, STATUS_META,
  type AiState, type Entity, type EntityType, type GraphId, type ProjectData, type Relationship, type Status, type VisualMetadata, type WorldEvent,
} from "../data/types";
import { ENTITY_TYPE_LABELS } from "./constants";
import { sanitizeHtml } from "./sanitize";

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | undefined =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined;
const texts = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(text).filter((x): x is string => !!x) : typeof v === "string" && v ? [v] : [];
const list = (v: unknown): Loose[] => (Array.isArray(v) ? v.filter(isObject) : []);
const number = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const status = (v: unknown): Status => (typeof v === "string" && Object.hasOwn(STATUS_META, v) ? (v as Status) : "option");

const GRAPHS: GraphId[] = ["people", "factions", "cosmology", "map"];

// Older files hold a single x and y, which applied to every graph.
function positions(v: Loose): VisualMetadata["positions"] {
  const given = isObject(v.positions) ? v.positions : {};
  const out: VisualMetadata["positions"] = {};
  for (const g of GRAPHS) {
    const pair = given[g];
    const x = number(Array.isArray(pair) ? pair[0] : v.x), y = number(Array.isArray(pair) ? pair[1] : v.y);
    if (x !== undefined && y !== undefined) out[g] = [x, y];
  }
  return out;
}

function entity(e: Loose): Entity | null {
  const id = text(e.id);
  const type = text(e.type);
  if (!id || !type || !Object.hasOwn(ENTITY_TYPE_LABELS, type)) return null;
  const v = isObject(e.visualMetadata) ? e.visualMetadata : {};
  const fields: Record<string, string | string[]> = {};
  if (isObject(e.fields)) {
    for (const [k, value] of Object.entries(e.fields)) fields[k] = Array.isArray(value) ? texts(value) : text(value) ?? "";
  }
  return {
    id, type: type as EntityType, name: text(e.name) || "Untitled", status: status(e.status),
    aliases: texts(e.aliases), tags: texts(e.tags), fields, sourceText: text(e.sourceText),
    shortSummary: text(e.shortSummary), fullDescription: text(e.fullDescription),
    publicKnowledge: text(e.publicKnowledge), secretKnowledge: text(e.secretKnowledge), privateNotes: text(e.privateNotes),
    visualMetadata: { positions: positions(v), color: text(v.color), cluster: text(v.cluster) },
    sourceReferences: list(e.sourceReferences).map((s) => ({
      sourceFile: text(s.sourceFile) ?? "", page: text(s.page), section: text(s.section), excerpt: text(s.excerpt), kind: text(s.kind),
    })),
    createdAt: number(e.createdAt) ?? Date.now(), updatedAt: number(e.updatedAt) ?? Date.now(),
  };
}

function aiState(v: unknown): AiState | undefined {
  if (!isObject(v)) return undefined;
  const read = isObject(v.read) ? v.read : {};
  return {
    read: Object.fromEntries(Object.entries(read).map(([id, marks]) => [id, texts(marks)])),
    skip: texts(v.skip),
    questions: list(v.questions).flatMap((q) => {
      const id = text(q.id), ask = text(q.text);
      return id && ask ? [{ id, text: ask, options: texts(q.options), quote: text(q.quote), answer: text(q.answer) }] : [];
    }),
    held: list(v.held).flatMap((h) => {
      const id = text(h.id);
      return id && isObject(h.change) ? [{ id, reason: text(h.reason) ?? "", change: h.change }] : [];
    }),
  };
}

// Reads a world file that may be hand-written, from an older version, or damaged.
// Unusable records are left out and counted; a file that is not a world throws.
export function readProject(raw: unknown): { data: ProjectData; skipped: number } {
  if (!isObject(raw) || !Array.isArray(raw.entities)) throw new Error("This file is not a Worldbuilding Visualizer world.");
  const entities = list(raw.entities).map(entity).filter((e): e is Entity => !!e);
  const ids = new Set(entities.map((e) => e.id));
  const known = (v: unknown) => texts(v).filter((id) => ids.has(id));

  const relationships = list(raw.relationships).flatMap((r, i): Relationship[] => {
    const sourceId = text(r.sourceId), targetId = text(r.targetId), type = text(r.relationshipType);
    if (!sourceId || !targetId || !ids.has(sourceId) || !ids.has(targetId)) return [];
    return [{
      id: text(r.id) ?? `r-${i + 1}`, sourceId, targetId, label: text(r.label), status: status(r.status),
      relationshipType: type && Object.hasOwn(RELATIONSHIP_LABELS, type) ? (type as Relationship["relationshipType"]) : "other",
      direction: r.direction === "mutual" ? "mutual" : "directed",
    }];
  });
  const events = list(raw.events).map((e, i): WorldEvent => ({
    id: text(e.id) ?? `ev-${i + 1}`, title: text(e.title) || "Untitled event", summary: text(e.summary), era: text(e.era),
    participants: known(e.participants), locations: known(e.locations), factions: known(e.factions),
    relativeOrder: number(e.relativeOrder) ?? i + 1, status: status(e.status), branchId: text(e.branchId),
    kind: e.kind === "historical" ? "historical" : "plot",
  }));

  const meta = isObject(raw.meta) ? raw.meta : {};
  const map = text(meta.mapImage);
  const count = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return {
    data: {
      entities, relationships, events,
      meta: {
        version: 1, title: text(meta.title) || "My World",
        writing: sanitizeHtml(text(meta.writing) ?? ""),
        mapImage: map && /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(map) ? map : undefined,
        ai: aiState(meta.ai),
      },
    },
    skipped: count(raw.entities) + count(raw.relationships) + count(raw.events) - entities.length - relationships.length - events.length,
  };
}

export const blankProject = (title: string): ProjectData =>
  ({ entities: [], relationships: [], events: [], meta: { version: 1, title } });
