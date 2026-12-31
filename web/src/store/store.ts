import { create } from "zustand";
import type { AiState, Entity, EntityType, GraphId, ProjectData, Relationship, WorldEvent } from "../data/types";
import { ENTITY_TYPE_LABELS, STARTER_FIELDS } from "../lib/constants";
import { blankProject, readProject } from "../lib/project";
import { ConflictError, storage, type SnapshotInfo } from "../storage";

type Table<T> = Record<string, T>;

export interface World {
  entities: Table<Entity>;
  relationships: Table<Relationship>;
  events: Table<WorldEvent>;
  title: string;
  writing: string;
  mapImage: string | null;
  ai: AiState;
}

const NO_AI: AiState = { read: {}, skip: [], questions: [], held: [] };

type SaveState = "saved" | "saving" | "error" | "conflict";

interface State extends World {
  phase: "loading" | "welcome" | "ready" | "failed";
  loadError: string;
  worldKey: number; // changes when a different world is loaded
  selectedId: string | null;
  saveState: SaveState;
  saveError: string;
  theme: "light" | "dark";
  highlightChanges: boolean;
  lastCheckpointAt: number | null;
  snapshots: SnapshotInfo[];
  undoStack: World[];
  redoStack: World[];

  init: () => Promise<void>;
  openWorld: (data: ProjectData) => void;
  replaceWorld: (data: ProjectData, checkpointLabel: string) => Promise<void>;
  exportProject: () => ProjectData;

  change: (part: Partial<World>) => void; // several edits as one undo step
  setAi: (part: Partial<AiState>) => void;
  setTitle: (title: string) => void;
  setWriting: (html: string) => void;
  setMapImage: (dataUrl: string | null) => void;
  setTheme: (t: "light" | "dark") => void;
  setHighlightChanges: (on: boolean) => void;
  select: (id: string | null) => void;

  patchEntity: (id: string, patch: Partial<Entity>) => void;
  arrange: (graph: GraphId, spots: Record<string, [number, number]>) => void;
  deleteEntity: (id: string) => void;
  newEntity: (type: EntityType, patch?: Partial<Entity>) => string;
  upsertRelationship: (r: Relationship) => void;
  deleteRelationships: (ids: string[]) => void;
  addRelationship: (sourceId: string, targetId: string) => void;
  upsertEvent: (ev: WorldEvent) => void;
  newEvent: (kind: WorldEvent["kind"]) => string;
  moveEvent: (id: string, by: -1 | 1) => void;
  deleteEvent: (id: string) => void;
  undo: () => void;
  redo: () => void;

  refreshSnapshots: () => Promise<void>;
  checkpoint: (label: string) => Promise<string>; // the new version's id
  restore: (id: string) => Promise<void>;
  deleteSnapshot: (id: string) => Promise<void>;
}

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const byId = <T extends { id: string }>(list: T[]): Table<T> => Object.fromEntries(list.map((x) => [x.id, x]));
const without = <T,>(table: Table<T>, ids: string[]): Table<T> =>
  Object.fromEntries(Object.entries(table).filter(([id]) => !ids.includes(id)));

const prefs = {
  get: (key: string) => { try { return localStorage.getItem(`wv-${key}`); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(`wv-${key}`, value); } catch { /* private window */ } },
};

export const worldOf = ({ entities, relationships, events, title, writing, mapImage, ai }: World): World =>
  ({ entities, relationships, events, title, writing, mapImage, ai });

let lastEditAt = 0;

export const useStore = create<State>((set, get) => {
  // Applies an edit as one undo step. A burst of typing counts as a single step.
  const edit = (change: Partial<World>) => {
    const now = Date.now();
    const continues = get().undoStack.length > 0 && now - lastEditAt < 500;
    lastEditAt = now;
    set((s) => ({
      ...change,
      undoStack: continues ? s.undoStack : [...s.undoStack.slice(-49), worldOf(s)],
      redoStack: [],
    }));
  };
  const step = (from: "undoStack" | "redoStack", to: "undoStack" | "redoStack") => {
    const s = get();
    const next = s[from].at(-1);
    if (!next) return;
    lastEditAt = 0;
    set({
      ...next,
      [from]: s[from].slice(0, -1),
      [to]: [...s[to].slice(-49), worldOf(s)],
      selectedId: s.selectedId && next.entities[s.selectedId] ? s.selectedId : null,
    });
  };

  return {
    phase: "loading", loadError: "", worldKey: 0,
    entities: {}, relationships: {}, events: {},
    title: "", writing: "", mapImage: null, ai: NO_AI,
    selectedId: null, saveState: "saved", saveError: "",
    theme: prefs.get("theme") === "dark" ? "dark" : "light",
    highlightChanges: prefs.get("highlight") === "1",
    lastCheckpointAt: null,
    snapshots: [], undoStack: [], redoStack: [],

    init: async () => {
      try {
        const raw = await storage.load();
        if (raw === null) return set({ phase: "welcome" });
        get().openWorld(readProject(raw).data);
        dirty = false; // just loaded, nothing to save
        set({ saveState: "saved" });
        void get().refreshSnapshots();
      } catch (e) {
        set({ phase: "failed", loadError: (e as Error).message });
      }
    },

    openWorld: (data) => {
      set((s) => ({
        phase: "ready", worldKey: s.worldKey + 1,
        entities: byId(data.entities), relationships: byId(data.relationships), events: byId(data.events),
        title: data.meta.title, writing: data.meta.writing ?? "", mapImage: data.meta.mapImage ?? null, ai: data.meta.ai ?? NO_AI,
        selectedId: null, undoStack: [], redoStack: [],
      }));
    },

    replaceWorld: async (data, label) => {
      await get().checkpoint(label); // if this fails, the current world is left alone
      get().openWorld(data);
    },

    exportProject: () => {
      const s = get();
      return {
        entities: Object.values(s.entities), relationships: Object.values(s.relationships), events: Object.values(s.events),
        meta: { version: 1, title: s.title, exportedAt: Date.now(), writing: s.writing, mapImage: s.mapImage ?? undefined, ai: s.ai === NO_AI ? undefined : s.ai },
      };
    },

    change: (part) => { lastEditAt = 0; edit(part); lastEditAt = 0; },
    setAi: (part) => set((s) => ({ ai: { ...s.ai, ...part } })), // bookkeeping, not an edit to undo
    setTitle: (title) => edit({ title }),
    setWriting: (writing) => { if (writing !== get().writing) edit({ writing }); },
    setMapImage: (mapImage) => edit({ mapImage }),
    setTheme: (theme) => { prefs.set("theme", theme); set({ theme }); },
    setHighlightChanges: (on) => { prefs.set("highlight", on ? "1" : "0"); set({ highlightChanges: on }); },
    select: (selectedId) => set({ selectedId }),

    patchEntity: (id, patch) => {
      const { entities } = get();
      if (entities[id]) edit({ entities: { ...entities, [id]: { ...entities[id], ...patch, updatedAt: Date.now() } } });
    },
    arrange: (graph, spots) => { // not a change to the story, so updatedAt stays
      const entities = { ...get().entities };
      for (const [id, spot] of Object.entries(spots)) {
        const e = entities[id];
        if (e) entities[id] = { ...e, visualMetadata: { ...e.visualMetadata, positions: { ...e.visualMetadata?.positions, [graph]: spot } } };
      }
      edit({ entities });
    },
    deleteEntity: (id) => {
      const s = get();
      const drop = (ids?: string[]) => ids?.filter((x) => x !== id);
      edit({
        entities: without(s.entities, [id]),
        relationships: without(s.relationships, Object.values(s.relationships).filter((r) => r.sourceId === id || r.targetId === id).map((r) => r.id)),
        events: byId(Object.values(s.events).map((ev) => ({
          ...ev, participants: drop(ev.participants), factions: drop(ev.factions), locations: drop(ev.locations),
        }))),
      });
      if (s.selectedId === id) set({ selectedId: null });
    },
    newEntity: (type, patch) => {
      const now = Date.now();
      const e: Entity = {
        id: uid(type), type, name: `New ${ENTITY_TYPE_LABELS[type].toLowerCase()}`,
        status: type === "openQuestion" ? "unresolved" : "option",
        fields: Object.fromEntries((STARTER_FIELDS[type] ?? []).map((k) => [k, ""])),
        createdAt: now, updatedAt: now, ...patch,
      };
      edit({ entities: { ...get().entities, [e.id]: e } });
      set({ selectedId: e.id });
      return e.id;
    },

    upsertRelationship: (r) => edit({ relationships: { ...get().relationships, [r.id]: r } }),
    deleteRelationships: (ids) => edit({ relationships: without(get().relationships, ids) }),
    addRelationship: (sourceId, targetId) => get().upsertRelationship({
      id: uid("rel"), sourceId, targetId, relationshipType: "other", label: "", direction: "directed", status: "option",
    }),

    upsertEvent: (ev) => edit({ events: { ...get().events, [ev.id]: ev } }),
    newEvent: (kind) => {
      const { events } = get();
      const id = uid("event");
      const relativeOrder = Math.max(0, ...Object.values(events).map((e) => e.relativeOrder)) + 1;
      get().upsertEvent({ id, title: "New event", kind, status: "option", relativeOrder });
      return id;
    },
    moveEvent: (id, by) => {
      const order = Object.values(get().events).sort((a, b) => a.relativeOrder - b.relativeOrder);
      const from = order.findIndex((e) => e.id === id);
      const to = from + by;
      if (from < 0 || to < 0 || to >= order.length) return;
      [order[from], order[to]] = [order[to], order[from]];
      edit({ events: byId(order.map((e, i) => ({ ...e, relativeOrder: i + 1 }))) });
    },
    deleteEvent: (id) => edit({ events: without(get().events, [id]) }),

    undo: () => step("undoStack", "redoStack"),
    redo: () => step("redoStack", "undoStack"),

    refreshSnapshots: async () => {
      const snapshots = await storage.listSnapshots();
      set({ snapshots, lastCheckpointAt: snapshots[0]?.ts ?? null });
    },
    checkpoint: async (label) => {
      const { id } = await storage.addSnapshot(label, get().exportProject());
      await get().refreshSnapshots();
      return id;
    },
    deleteSnapshot: async (id) => {
      await storage.deleteSnapshot(id);
      await get().refreshSnapshots();
    },
    restore: async (id) => {
      const { data } = readProject(await storage.loadSnapshot(id));
      await get().replaceWorld(data, "Before restoring an older version");
    },
  };
});

// ── Autosave ────────────────────────────────────────────────────────────────
// Every change is written shortly after it is made. A failed save is retried
// until it works, and the page warns before closing with unsaved changes.
let dirty = false;
let writing = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const schedule = (ms: number) => { clearTimeout(timer); timer = setTimeout(flush, ms); };

async function flush() {
  if (writing || !dirty || useStore.getState().saveState === "conflict") return;
  clearTimeout(timer);
  writing = true;
  dirty = false;
  try {
    await storage.save(useStore.getState().exportProject());
    useStore.setState({ saveState: dirty ? "saving" : "saved", saveError: "" });
    if (dirty) schedule(500);
  } catch (e) {
    dirty = true;
    const conflict = e instanceof ConflictError;
    useStore.setState({ saveState: conflict ? "conflict" : "error", saveError: (e as Error).message });
    if (!conflict) schedule(3000);
  } finally {
    writing = false;
  }
}

useStore.subscribe((s, p) => {
  if (s.phase !== "ready") return;
  const same = s.entities === p.entities && s.relationships === p.relationships && s.events === p.events
    && s.writing === p.writing && s.title === p.title && s.mapImage === p.mapImage && s.ai === p.ai;
  if (same) return;
  dirty = true;
  if (s.saveState === "saved") useStore.setState({ saveState: "saving" });
  if (s.saveState !== "conflict") schedule(500);
});

document.addEventListener("visibilitychange", () => { if (document.hidden) void flush(); });
window.addEventListener("beforeunload", (e) => {
  if (!dirty && !writing) return;
  void flush();
  e.preventDefault();
});

export const newBlankWorld = (title: string) => blankProject(title.trim() || "My World");
