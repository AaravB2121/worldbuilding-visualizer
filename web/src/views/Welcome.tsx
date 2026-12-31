import { useRef, useState } from "react";
import { useStore, newBlankWorld } from "../store/store";
import { sampleWorld } from "../data/sample";
import { readProject } from "../lib/project";
import type { ProjectData } from "../data/types";

// First launch, and "New world" later on. An existing world is saved to Version
// History before it is replaced.
export function Welcome({ onDone }: { onDone?: () => void }) {
  const openWorld = useStore((s) => s.openWorld);
  const replaceWorld = useStore((s) => s.replaceWorld);
  const [title, setTitle] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const begin = async (make: () => ProjectData | Promise<ProjectData>) => {
    try {
      const data = await make();
      if (onDone) await replaceWorld(data, "Before starting another world");
      else openWorld(data);
      onDone?.();
    } catch (e) {
      alert("That did not work: " + (e as Error).message);
    }
  };

  return (
    <div className="start">
      <div>
        <span className="eyebrow">Worldbuilding Visualizer</span>
        <h1>{onDone ? "Start another world" : "See your story world"}</h1>
        <p className="muted">
          {onDone
            ? "This replaces the world you have open. It is saved to Version History first, so you can bring it back."
            : "Characters, factions, places, scenes and open questions, all connected. Everything you write is saved on this computer."}
        </p>
        <div className="choices">
          <form className="panel" onSubmit={(e) => { e.preventDefault(); void begin(() => newBlankWorld(title)); }}>
            <h3>Start your own</h3>
            <input autoFocus aria-label="Name of your world" placeholder="Name of your world" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="btn primary">Create a blank world</button>
          </form>
          <div className="panel">
            <h3>Look around first</h3>
            <p className="muted">Open a small finished example, a harbor town whose sea walks out nine days a year.</p>
            <button className="btn" onClick={() => begin(sampleWorld)}>Explore the example</button>
          </div>
        </div>
        <div className="ws-actions">
          <button className="btn" onClick={() => fileRef.current?.click()}>Open a world file</button>
          {onDone && <button className="btn" onClick={onDone}>Cancel</button>}
          <input ref={fileRef} type="file" accept=".json,application/json" hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void begin(async () => openFile(await f.text()));
            }} />
        </div>
      </div>
    </div>
  );
}

function openFile(contents: string): ProjectData {
  let raw: unknown;
  try { raw = JSON.parse(contents); } catch { throw new Error("This file is not a Worldbuilding Visualizer world."); }
  const { data, skipped } = readProject(raw);
  if (skipped) alert(`Opened, but ${skipped} ${skipped === 1 ? "entry" : "entries"} could not be read and ${skipped === 1 ? "was" : "were"} left out.`);
  return data;
}
