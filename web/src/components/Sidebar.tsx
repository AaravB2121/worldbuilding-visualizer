import { useStore } from "../store/store";
import { TABS, TAB_GROUPS } from "../lib/constants";
import { download } from "../lib/files";
import { setHidden, useAi } from "../ai/run";
import { storage } from "../storage";

const SAVE_TEXT = {
  saved: storage.kind === "file" ? "Saved to your computer" : "Saved in this browser",
  saving: "Saving…",
  error: "Not saved, retrying…",
  conflict: "Not saved",
};

export function Sidebar({ active, onTab, onNewWorld }: { active: string; onTab: (id: string) => void; onNewWorld: () => void }) {
  const s = useStore();
  const aiHidden = useAi((a) => a.hidden);

  const doExport = () => {
    const slug = s.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "world";
    download(`${slug}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(s.exportProject(), null, 2));
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <input aria-label="Name of this world" value={s.title} placeholder="Name your world" onChange={(e) => s.setTitle(e.target.value)} />
        <span className="sub">Worldbuilding Visualizer</span>
      </div>

      {TAB_GROUPS.map((g) => (
        <nav key={g} aria-label={g}>
          <div className="nav-group">{g}</div>
          {TABS.filter((t) => t.group === g).map((t) => (
            <button key={t.id} className="nav-btn" aria-current={active === t.id} onClick={() => onTab(t.id)}>
              <span className="ico" />
              {t.label}
            </button>
          ))}
        </nav>
      ))}

      <div className="sidebar-foot">
        <div className="save-line" role="status">
          <span className={"save-dot " + s.saveState} />
          {SAVE_TEXT[s.saveState]}
        </div>
        <div className="ws-actions">
          <button className="btn" disabled={!s.undoStack.length} onClick={s.undo} title="Ctrl+Z">Undo</button>
          <button className="btn" disabled={!s.redoStack.length} onClick={s.redo} title="Ctrl+Shift+Z or Ctrl+Y">Redo</button>
        </div>
        <div className="ws-actions">
          <button className="btn" onClick={doExport} title="Download this world as one file">Export</button>
          <button className="btn" onClick={onNewWorld} title="Start a new world or open a file">New / open</button>
        </div>
        <button className="btn" onClick={() => s.setTheme(s.theme === "dark" ? "light" : "dark")}>
          {s.theme === "dark" ? "Use light theme" : "Use dark theme"}
        </button>
        {aiHidden && <button className="btn" onClick={() => setHidden(false)}>Show the AI helper</button>}
        {s.lastCheckpointAt != null && (
          <button className="btn" onClick={() => s.setHighlightChanges(!s.highlightChanges)} title="Outline cards edited since you last saved a version">
            {s.highlightChanges ? "Hide recent changes" : "Show recent changes"}
          </button>
        )}
      </div>
    </aside>
  );
}
