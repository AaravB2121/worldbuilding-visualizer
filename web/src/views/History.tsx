import { useEffect, useState, type ReactNode } from "react";
import { useStore } from "../store/store";
import { diffProjects, type ProjectDiff } from "../lib/diff";
import { readProject } from "../lib/project";
import { storage } from "../storage";

// Browse saved versions, see what changed since each one, and restore any of them.
export function History() {
  const historyList = useStore((s) => s.snapshots);
  const checkpoint = useStore((s) => s.checkpoint);
  const restore = useStore((s) => s.restore);
  const deleteSnapshot = useStore((s) => s.deleteSnapshot);
  const exportProject = useStore((s) => s.exportProject);
  const refresh = useStore((s) => s.refreshSnapshots);
  const lastCheckpointAt = useStore((s) => s.lastCheckpointAt);

  const [label, setLabel] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [diff, setDiff] = useState<ProjectDiff | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { refresh().catch(() => {}); }, [refresh]);

  const attempt = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try { await action(); } catch (e) { alert("That did not work: " + (e as Error).message); }
    setBusy(false);
  };

  const openDiff = async (id: string) => {
    if (openId === id) { setOpenId(null); setDiff(null); return; }
    setOpenId(id); setDiff(null);
    await attempt(async () => setDiff(diffProjects(readProject(await storage.loadSnapshot(id)).data, readProject(exportProject()).data)));
  };

  const doCheckpoint = () => attempt(async () => {
    await checkpoint(label.trim() || "Checkpoint");
    setLabel("");
  });

  const doRestore = async (id: string, lbl: string) => {
    if (!confirm(`Restore "${lbl}"?\n\nYour current state is saved as a checkpoint first, so this is reversible.`)) return;
    await attempt(() => restore(id));
  };

  return (
    <div>
      <div className="toolbar" style={{ marginBottom: 18 }}>
        <input value={label} placeholder="Name this version…" onChange={(e) => setLabel(e.target.value)} style={{ maxWidth: 260 }} />
        <button className="btn primary" disabled={busy} onClick={doCheckpoint}>Save this version</button>
        <span className="faint mono" style={{ fontSize: 11, marginLeft: "auto" }}>
          {historyList.length} saved. One is also made before you import, restore, start a new world, or let an AI update it.
        </span>
      </div>

      {historyList.length === 0 && (
        <p className="empty">No saved versions yet. Save one before a big rewrite, so you can always come back.</p>
      )}

      <div className="tl">
        {historyList.map((h) => {
          const open = openId === h.id;
          return (
            <div key={h.id} className="tl-item" style={{ cursor: "default" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                <span className="tl-era">{new Date(h.ts).toLocaleString()}</span>
                {lastCheckpointAt === h.ts && <span className="tag">latest</span>}
              </div>
              <h4 style={{ marginBottom: 6 }}>{h.label}</h4>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={() => openDiff(h.id)}>{open ? "Hide changes" : "What changed since here"}</button>
                <button className="btn danger" disabled={busy} onClick={() => doRestore(h.id, h.label)}>Restore this version</button>
                <button className="btn danger" disabled={busy} onClick={() => { if (confirm(`Delete the saved version “${h.label}”? Your current world is not affected.`)) void attempt(() => deleteSnapshot(h.id)); }}>Delete</button>
              </div>
              {open && (
                <div className="panel" style={{ marginTop: 10 }}>
                  {!diff && <p className="faint" style={{ margin: 0 }}>Computing…</p>}
                  {diff && <DiffView diff={diff} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DiffView({ diff }: { diff: ProjectDiff }) {
  if (diff.total === 0) return <p className="muted" style={{ margin: 0 }}>No differences. Your world matches this version.</p>;
  return (
    <div style={{ fontSize: 13 }}>
      <p className="faint mono" style={{ fontSize: 11, marginTop: 0 }}>Changes from this version until now</p>
      {diff.added.length > 0 && (
        <Section title={`Added (${diff.added.length})`} color="var(--green)">
          {diff.added.map((e) => <div key={e.id}>{e.name} <span className="faint">· {e.type}</span></div>)}
        </Section>
      )}
      {diff.removed.length > 0 && (
        <Section title={`Removed (${diff.removed.length})`} color="var(--red)">
          {diff.removed.map((e) => <div key={e.id}>{e.name} <span className="faint">· {e.type}</span></div>)}
        </Section>
      )}
      {diff.changed.length > 0 && (
        <Section title={`Edited (${diff.changed.length})`} color="var(--gold)">
          {diff.changed.map((e) => (
            <div key={e.id} style={{ marginBottom: 5 }}>
              <b>{e.name}</b>
              <ul style={{ margin: "2px 0 0", paddingLeft: 18 }}>{e.changes.map((c, i) => <li key={i} className="muted">{c}</li>)}</ul>
            </div>
          ))}
        </Section>
      )}
      {(diff.relAdded || diff.relRemoved || diff.relChanged || diff.eventAdded || diff.eventRemoved || diff.eventChanged) ? (
        <p className="muted" style={{ marginBottom: 0 }}>
          Relationships: {diff.relAdded} added, {diff.relRemoved} removed, {diff.relChanged} edited. Events: {diff.eventAdded} added, {diff.eventRemoved} removed, {diff.eventChanged} edited.
        </p>
      ) : null}
      {diff.other.map((line) => <p key={line} className="muted" style={{ marginBottom: 0 }}>{line}</p>)}
    </div>
  );
}

function Section({ title, color, children }: { title: string; color: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="mono" style={{ fontSize: 11, letterSpacing: ".1em", textTransform: "uppercase", color, marginBottom: 4 }}>{title}</div>
      {children}
    </div>
  );
}
