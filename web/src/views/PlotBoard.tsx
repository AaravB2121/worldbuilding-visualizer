import { useMemo, useState } from "react";
import { useStore } from "../store/store";
import { STATUS_META, type Entity } from "../data/types";
import { clickable } from "../lib/clickable";
import { displayColor } from "../lib/colors";
import { SCENE_FIELDS } from "../lib/constants";
import { StatusBadge } from "../components/StatusBadge";

function num(v?: string | string[]): number {
  const n = parseFloat(Array.isArray(v) ? v[0] : v ?? "");
  return Number.isFinite(n) ? n : 9999;
}
function fv(e: Entity, k: string): string {
  const v = e.fields?.[k];
  return Array.isArray(v) ? v.join(", ") : v ?? "";
}

export function PlotBoard() {
  const entities = useStore((s) => s.entities);
  const newEntity = useStore((s) => s.newEntity);
  const select = useStore((s) => s.select);
  const selectedId = useStore((s) => s.selectedId);
  const [view, setView] = useState<"board" | "list">("board");
  const [groupBy, setGroupBy] = useState<"act" | "arc" | "status">("act");

  const scenes = useMemo(() => Object.values(entities).filter((e) => e.type === "scene"), [entities]);

  const groups = useMemo(() => {
    const g: Record<string, Entity[]> = {};
    for (const sc of scenes) {
      const key = groupBy === "status" ? STATUS_META[sc.status].label : fv(sc, groupBy) || "Unsorted";
      (g[key] ??= []).push(sc);
    }
    for (const k of Object.keys(g)) {
      g[k].sort((a, b) => num(a.fields?.order) - num(b.fields?.order) || a.name.localeCompare(b.name));
    }
    return g;
  }, [scenes, groupBy]);

  const newScene = () => {
    const order = Math.max(0, ...scenes.map((s) => num(s.fields?.order)).filter((n) => n < 9999)) + 1;
    newEntity("scene", {
      name: `New scene ${order}`,
      fields: { ...Object.fromEntries(SCENE_FIELDS.map((k) => [k, ""])), act: "Act I", order: String(order) },
    });
  };

  const toolbar = (
    <div className="toolbar" style={{ marginBottom: 16 }}>
      <button className="btn primary" onClick={newScene}>+ New scene</button>
      <span className="eyebrow">View</span>
      <select value={view} onChange={(e) => setView(e.target.value as "board" | "list")} style={{ width: "auto" }}>
        <option value="board">Board</option>
        <option value="list">List</option>
      </select>
      <span className="eyebrow">Group by</span>
      <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as "act" | "arc" | "status")} style={{ width: "auto" }}>
        <option value="act">Act</option>
        <option value="arc">Arc / storyline</option>
        <option value="status">Status</option>
      </select>
      <span className="faint mono" style={{ fontSize: 11 }}>{scenes.length} scenes. Click a card to edit it.</span>
    </div>
  );

  if (scenes.length === 0) {
    return (
      <div>
        {toolbar}
        <p className="empty">No scenes yet. Each scene is a card with its goal, conflict and what it reveals. Bigger story beats belong on the Timeline.</p>
      </div>
    );
  }

  if (view === "list") {
    const sorted = scenes.slice().sort((a, b) => fv(a, "act").localeCompare(fv(b, "act")) || num(a.fields?.order) - num(b.fields?.order));
    return (
      <div>
        {toolbar}
        <div className="tbl-wrap">
          <table className="matrix">
            <thead><tr><th>Scene</th><th>Act</th><th>Arc</th><th>POV</th><th>Goal</th><th>Status</th></tr></thead>
            <tbody>
              {sorted.map((sc) => (
                <tr key={sc.id}>
                  <td className="name" onClick={() => select(sc.id)}>{sc.name}</td>
                  <td className="faint">{fv(sc, "act")}</td>
                  <td className="faint">{fv(sc, "arc")}</td>
                  <td className="faint">{fv(sc, "pov")}</td>
                  <td className="faint">{fv(sc, "goal")}</td>
                  <td><StatusBadge status={sc.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div>
      {toolbar}
      <div style={{ display: "flex", gap: 14, overflowX: "auto", paddingBottom: 12, alignItems: "flex-start" }}>
        {Object.entries(groups).map(([key, list]) => (
          <div key={key} style={{ minWidth: 272, flex: "0 0 272px" }}>
            <div className="eyebrow" style={{ marginBottom: 10, display: "flex", justifyContent: "space-between" }}>
              <span>{key}</span><span className="faint">{list.length}</span>
            </div>
            {list.map((sc) => (
              <div
                key={sc.id}
                className="card"
                style={{ marginBottom: 10, borderLeftColor: displayColor(sc.visualMetadata?.color), outline: selectedId === sc.id ? "1px solid var(--gold)" : undefined }}
                {...clickable(() => select(sc.id))}
              >
                <h3 style={{ fontSize: 14 }}>{sc.name}</h3>
                {fv(sc, "goal") && <p style={{ marginBottom: 4 }}><span className="faint mono" style={{ fontSize: 9, letterSpacing: ".1em" }}>GOAL </span>{fv(sc, "goal")}</p>}
                {fv(sc, "conflict") && <p><span className="faint mono" style={{ fontSize: 9, letterSpacing: ".1em" }}>CONFLICT </span>{fv(sc, "conflict")}</p>}
                <div className="card-foot">
                  <StatusBadge status={sc.status} />
                  {fv(sc, "pov") && <span className="tag">POV: {fv(sc, "pov")}</span>}
                  {groupBy !== "arc" && fv(sc, "arc") && <span className="tag">{fv(sc, "arc")}</span>}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
