// Where a world is kept. Started through the program, it is a file on disk; opened
// directly as an HTML page, it is this browser's own storage. Same operations either way.
import type { ProjectData } from "./data/types";

export interface SnapshotInfo { id: string; ts: number; label: string }

// Thrown when the stored world is newer than the one this tab has.
export class ConflictError extends Error {}

export interface Storage {
  kind: "file" | "browser";
  load(): Promise<unknown | null>; // null: nothing saved yet
  save(data: ProjectData): Promise<void>;
  listSnapshots(): Promise<SnapshotInfo[]>;
  loadSnapshot(id: string): Promise<unknown>;
  addSnapshot(label: string, data: ProjectData): Promise<SnapshotInfo>;
  deleteSnapshot(id: string): Promise<void>;
}

class FileStorage implements Storage {
  kind = "file" as const;
  private revision = "";

  private async request(path: string, init?: RequestInit): Promise<Response> {
    const res = await fetch(path, { cache: "no-store", ...init });
    if (res.status === 409) throw new ConflictError();
    if (!res.ok) throw new Error((await res.text()).trim() || `Error ${res.status}`);
    return res;
  }
  async load() {
    const res = await this.request("/api/data");
    this.revision = res.headers.get("X-Revision") ?? "";
    return res.status === 204 ? null : res.json();
  }
  async save(data: ProjectData) {
    const res = await this.request("/api/data", {
      method: "PUT", body: JSON.stringify(data, null, 2),
      headers: { "Content-Type": "application/json", "X-Revision": this.revision },
    });
    this.revision = res.headers.get("X-Revision") ?? "";
  }
  async listSnapshots() { return (await this.request("/api/history")).json(); }
  async loadSnapshot(id: string) { return (await (await this.request(`/api/history/${id}`)).json()).data; }
  async addSnapshot(label: string, data: ProjectData) {
    return (await this.request("/api/history", {
      method: "POST", body: JSON.stringify({ label, data }), headers: { "Content-Type": "application/json" },
    })).json();
  }
  async deleteSnapshot(id: string) { await this.request(`/api/history/${id}`, { method: "DELETE" }); }
}

const done = <T,>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

class BrowserStorage implements Storage {
  kind = "browser" as const;
  private revision = 0;
  private opened?: Promise<IDBDatabase>;

  private async table(name: "world" | "history", mode: IDBTransactionMode) {
    this.opened ??= (() => {
      const open = indexedDB.open("worldbuilding-visualizer", 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore("world");
        open.result.createObjectStore("history", { keyPath: "id" });
      };
      return done(open);
    })();
    return (await this.opened).transaction(name, mode).objectStore(name);
  }
  async load() {
    const row = await done((await this.table("world", "readonly")).get("current"));
    this.revision = row?.revision ?? 0;
    return row?.data ?? null;
  }
  async save(data: ProjectData) {
    const table = await this.table("world", "readwrite");
    const row = await done(table.get("current"));
    if ((row?.revision ?? 0) !== this.revision) throw new ConflictError();
    await done(table.put({ revision: this.revision + 1, data }, "current"));
    this.revision++;
  }
  async listSnapshots() {
    const rows: (SnapshotInfo & { data: unknown })[] = await done((await this.table("history", "readonly")).getAll());
    return rows.map(({ id, ts, label }) => ({ id, ts, label })).sort((a, b) => b.ts - a.ts);
  }
  async loadSnapshot(id: string) { return (await done((await this.table("history", "readonly")).get(id)))?.data; }
  async addSnapshot(label: string, data: ProjectData) {
    const ts = Date.now();
    const info = { id: String(ts), ts, label };
    await done((await this.table("history", "readwrite")).put({ ...info, data }));
    return info;
  }
  async deleteSnapshot(id: string) { await done((await this.table("history", "readwrite")).delete(id)); }
}

export const storage: Storage = location.protocol === "file:" ? new BrowserStorage() : new FileStorage();
