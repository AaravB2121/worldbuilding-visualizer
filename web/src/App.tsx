import { useEffect, useState } from "react";
import { useStore } from "./store/store";
import { Sidebar } from "./components/Sidebar";
import { Inspector } from "./components/Inspector";
import { GlobalSearch } from "./components/GlobalSearch";
import { AddFiles } from "./components/AddFiles";
import { EntityCards } from "./components/EntityCards";
import { Dashboard } from "./views/Dashboard";
import { PowerMatrix } from "./views/PowerMatrix";
import { Timeline } from "./views/Timeline";
import { RelationshipsView, FactionsView, CosmologyView, RegionsView } from "./views/Graphs";
import { PlotBoard } from "./views/PlotBoard";
import { Writing } from "./views/Writing";
import { History } from "./views/History";
import { Welcome } from "./views/Welcome";
import { AiButton } from "./components/AiButton";
import { AiPanel } from "./components/AiPanel";
import { useAi } from "./ai/run";
import { storage } from "./storage";
import type { EntityType } from "./data/types";
import { TABS } from "./lib/constants";

const META: Record<string, { title: string; lede: string; fullHeight?: boolean }> = {
  dashboard: { title: "At a Glance", lede: "What is settled, what is open, and what you touched last." },
  characters: { title: "The Cast", lede: "Everyone in the story, in the groups you give them." },
  relationships: { title: "Relationships", lede: "Who is tied to whom, and how.", fullHeight: true },
  factions: { title: "Factions & Powers", lede: "Families, governments, faiths and crews, and what lies between them.", fullHeight: true },
  regions: { title: "Map", lede: "Where everything is. Each region also records who rules it on paper and who rules it in fact.", fullHeight: true },
  locations: { title: "Locations", lede: "Places, their mood, and who controls them." },
  cosmology: { title: "Cosmology", lede: "Deities, forces, peoples and places, and how they give rise to each other.", fullHeight: true },
  species: { title: "Species & Bloodlines", lede: "Peoples, families, and what they pass down." },
  religions: { title: "Religions", lede: "What people believe, and what it asks of them." },
  powers: { title: "Power Systems", lede: "Magic, technology and influence side by side: what each allows, and what it costs." },
  lore: { title: "Items & Themes", lede: "Artifacts, creatures, resources, and the ideas running underneath." },
  timeline: { title: "Timeline", lede: "History and plot in order, with room for versions you have not chosen between." },
  plot: { title: "Plot & Scenes", lede: "Scene by scene: goal, conflict, what is revealed, what pays off." },
  writing: { title: "Writing", lede: "A plain page for prose and loose notes.", fullHeight: true },
  questions: { title: "Open Questions", lede: "What you have not decided yet." },
  sources: { title: "Sources", lede: "The notebooks, drafts and research your world comes from." },
  history: { title: "Version History", lede: "Save a version, see what changed since, and go back if you need to." },
};

export function App() {
  const init = useStore((s) => s.init);
  const phase = useStore((s) => s.phase);
  const loadError = useStore((s) => s.loadError);
  const worldKey = useStore((s) => s.worldKey);
  const title = useStore((s) => s.title);
  const saveState = useStore((s) => s.saveState);
  const saveError = useStore((s) => s.saveError);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const theme = useStore((s) => s.theme);
  const [tab, setTab] = useState("dashboard");
  const [mode, setMode] = useState<"normal" | "presentation" | "focus">("normal");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const aiOpen = useAi((s) => s.open);
  const [starting, setStarting] = useState(false);

  useEffect(() => { init(); }, [init]);
  // apply the color theme to the document root
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.title = title ? `${title} · Worldbuilding Visualizer` : "Worldbuilding Visualizer"; }, [title]);
  // undo/redo shortcuts (skip while typing in a field so native text-undo works)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (!(ev.ctrlKey || ev.metaKey)) return;
      const el = document.activeElement as HTMLElement | null;
      const tag = (el?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || el?.isContentEditable) return;
      const k = ev.key.toLowerCase();
      if (k === "z" && !ev.shiftKey) { ev.preventDefault(); useStore.getState().undo(); }
      else if ((k === "z" && ev.shiftKey) || k === "y") { ev.preventDefault(); useStore.getState().redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // open inspector automatically when something is selected
  useEffect(() => { if (selectedId) { setInspectorOpen(true); useAi.setState({ open: false }); } }, [selectedId]);

  if (phase === "loading") return <div className="loading">Opening your world…</div>;
  if (phase === "failed") {
    return (
      <div className="start"><div>
        <h1>Your world could not be opened</h1>
        <p>Nothing has been changed or overwritten. {storage.kind === "file" && "The file is world.json in the folder shown in the program’s window, and older versions are in the history folder beside it."}</p>
        <p className="mono faint">{loadError}</p>
        <button className="btn primary" onClick={() => location.reload()}>Try again</button>
      </div></div>
    );
  }
  if (phase === "welcome") return <Welcome />;
  if (starting) return <Welcome onDone={() => { setStarting(false); setTab("dashboard"); }} />;

  const meta = META[tab];
  const showAi = aiOpen && mode === "normal";
  const showInspector = inspectorOpen && !showAi && mode === "normal";
  const shellClass =
    "shell" +
    (mode === "presentation" ? " presentation" : "") +
    (mode === "focus" ? " focus" : "") +
    (!showInspector && !showAi ? " inspector-collapsed" : "");

  return (
    <div className={shellClass}>
      {mode === "focus" ? <div className="no-sidebar" /> : <Sidebar active={tab} onTab={setTab} onNewWorld={() => setStarting(true)} />}

      <main className="workspace">
        <div className="mobile-tabs">
          {TABS.map((t) => (
            <button key={t.id} className="nav-btn" aria-current={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>

        {saveState === "conflict" && (
          <div className="banner" role="alert">
            <span>This world was changed in another tab or program, so saving stopped here. Reload to see the newest version. The last thing you typed in this tab will be lost.</span>
            <button className="btn" onClick={() => location.reload()}>Reload</button>
          </div>
        )}
        {saveState === "error" && (
          <div className="banner" role="alert">
            {storage.kind === "file"
              ? "Your latest changes are not saved yet. Check that the Worldbuilding Visualizer window is still open, or start it again. Keep this tab open and it will save by itself."
              : `Your latest changes could not be saved in this browser (${saveError}). Use Export to keep them.`}
          </div>
        )}

        <header className="ws-head">
          <div>
            <h1 className="ws-title">{meta.title}</h1>
            <p className="ws-lede">{meta.lede}</p>
          </div>
          <div className="ws-actions">
            {mode === "normal" && <GlobalSearch />}
            <button className="btn" onClick={() => setMode(mode === "presentation" ? "normal" : "presentation")} title="Hide the details panel and search">
              {mode === "presentation" ? "Exit present" : "Present"}
            </button>
            <button className="btn" onClick={() => setMode(mode === "focus" ? "normal" : "focus")} title="Show only this page">
              {mode === "focus" ? "Exit focus" : "Focus"}
            </button>
            {mode === "normal" && (
              <button className="btn" onClick={() => { setInspectorOpen(!showInspector); useAi.setState({ open: false }); }}>
                {showInspector ? "Hide details" : "Show details"}
              </button>
            )}
          </div>
        </header>

        <div className={"ws-body" + (meta.fullHeight ? " no-pad" : "")}>
          <View key={worldKey} tab={tab} onTab={setTab} />
        </div>
        {mode === "normal" && <AiButton />}
      </main>

      {showAi && <AiPanel onTab={setTab} onOpen={(id) => { select(id); setInspectorOpen(true); useAi.setState({ open: false }); }} />}
      {showInspector && <Inspector onClose={() => { setInspectorOpen(false); select(null); }} />}
    </div>
  );
}

const CARDS: Record<string, EntityType[]> = {
  characters: ["character"], species: ["species", "bloodline"], religions: ["religion"], locations: ["location"],
  lore: ["artifact", "creature", "resource", "theme"], questions: ["openQuestion"], sources: ["sourceDoc"],
};

function View({ tab, onTab }: { tab: string; onTab: (id: string) => void }) {
  switch (tab) {
    case "dashboard": return <Dashboard onTab={onTab} />;
    case "characters": return <EntityCards key={tab} types={CARDS.characters} groupBy="cluster" empty="No characters yet. Start with a name; the rest can come later." />;
    case "relationships": return <RelationshipsView />;
    case "cosmology": return <CosmologyView />;
    case "factions": return <FactionsView />;
    case "species": return <EntityCards key={tab} types={CARDS.species} groupBy="type" empty="No peoples yet. Add a species, or a family whose blood matters." />;
    case "regions": return <RegionsView />;
    case "religions": return <EntityCards key={tab} types={CARDS.religions} empty="No faiths yet. What do people here pray to, and what does it cost them?" />;
    case "locations": return <EntityCards key={tab} types={CARDS.locations} groupBy="cluster" empty="No places yet. Add one your characters keep coming back to." />;
    case "powers": return <PowerMatrix />;
    case "lore": return <EntityCards key={tab} types={CARDS.lore} groupBy="type" empty="Nothing here yet. Add an object, a creature, something scarce, or a theme." />;
    case "timeline": return <Timeline />;
    case "writing": return <Writing />;
    case "plot": return <PlotBoard />;
    case "questions": return <EntityCards key={tab} types={CARDS.questions} empty="No open questions. Add what you have not decided, so it does not get lost." />;
    case "sources": return <EntityCards key={tab} types={CARDS.sources} actions={<AddFiles />} empty="No sources yet. Add the drafts and notes you already have, or list the notebooks and research this world comes from." />;
    case "history": return <History />;
    default: return null;
  }
}
