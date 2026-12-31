import { useMemo } from "react";
import { useStore } from "../store/store";
import type { Entity } from "../data/types";
import { clickable } from "../lib/clickable";
import { displayColor } from "../lib/colors";
import { StatusBadge } from "../components/StatusBadge";

const STEPS: { tab: string; title: string; text: string }[] = [
  { tab: "sources", title: "Bring in what you have", text: "Add the drafts and notes you have already written." },
  { tab: "characters", title: "Add your characters", text: "Even just a name and a role." },
  { tab: "relationships", title: "Connect them", text: "Drag from one to another and say what the tie is." },
  { tab: "regions", title: "Place them", text: "Add regions and locations, on your own map image if you have one." },
  { tab: "questions", title: "Write down what you don’t know", text: "Open questions stay visible until you settle them." },
];

export function Dashboard({ onTab }: { onTab: (id: string) => void }) {
  const entities = useStore((s) => s.entities);
  const select = useStore((s) => s.select);

  const all = useMemo(() => Object.values(entities), [entities]);
  const open = all.filter((e) => e.status !== "archived" && e.status !== "contradiction" && (e.type === "openQuestion" || e.status === "unresolved"));
  const contradictions = all.filter((e) => e.status === "contradiction");
  const recent = [...all].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);

  // Your groups, biggest first.
  const groups = useMemo(() => {
    const g: Record<string, Entity[]> = {};
    for (const e of all) {
      const name = e.visualMetadata?.cluster;
      if (name && e.type !== "scene" && e.type !== "sourceDoc" && e.status !== "archived") (g[name] ??= []).push(e);
    }
    return Object.entries(g).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [all]);

  if (all.length === 0) {
    return (
      <div className="grid">
        {STEPS.map((s) => (
          <div key={s.tab} className="card" {...clickable(() => onTab(s.tab))}>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </div>
    );
  }

  const row = (e: Entity, side: React.ReactNode) => (
    <div key={e.id} className="list-row" {...clickable(() => select(e.id))}><span>{e.name}</span>{side}</div>
  );

  return (
    <div>
      <div className="dash-row">
        <div className="panel">
          <h3>Still undecided</h3>
          {open.length === 0 && <p className="faint" style={{ margin: 0 }}>Nothing is waiting on a decision.</p>}
          {open.slice(0, 8).map((e) => row(e, <StatusBadge status={e.status} />))}
          <button className="btn" style={{ marginTop: 10 }} onClick={() => onTab("questions")}>All open questions</button>
        </div>
        <div className="panel">
          <h3>Recently edited</h3>
          {recent.map((e) => row(e, <span className="mono faint" style={{ fontSize: 10 }}>{new Date(e.updatedAt).toLocaleDateString()}</span>))}
          {contradictions.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <h3 style={{ color: "var(--red)" }}>Contradictions</h3>
              {contradictions.map((e) => row(e, <StatusBadge status={e.status} />))}
            </div>
          )}
        </div>
      </div>

      {groups.length === 0 && <p className="empty">Give entries a group in the panel on the right, and each group appears here.</p>}
      <div className="dash-grid">
        {groups.map(([name, members]) => (
          <div key={name} className="dash-cluster">
            <h3><span className="swatch" style={{ background: displayColor(members.find((e) => e.visualMetadata?.color)?.visualMetadata?.color) }} />{name}</h3>
            {members.map((e) => (
              <div key={e.id} className="dash-node" title={e.shortSummary} {...clickable(() => select(e.id))}>
                <span className="node-dot" style={{ background: displayColor(e.visualMetadata?.color) }} />
                {e.name}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
