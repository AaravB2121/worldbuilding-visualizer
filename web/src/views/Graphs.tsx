import { useMemo, useRef, useState } from "react";
import { GraphView } from "../components/GraphView";
import { NewEntityButton } from "../components/NewEntityButton";
import { useStore } from "../store/store";
import type { Entity, EntityType } from "../data/types";
import { loadMapImage } from "../lib/files";

const FACTION_TYPES: EntityType[] = ["faction", "house", "government", "religion"];
const COSMOLOGY_TYPES: EntityType[] = ["god", "divineForce", "species", "bloodline", "location"];
const MAP_TYPES: EntityType[] = ["region", "location"];

const isFaction = (e: Entity) => FACTION_TYPES.includes(e.type);
const isOnMap = (e: Entity) => MAP_TYPES.includes(e.type);

export function RelationshipsView() {
  const [cluster, setCluster] = useState("");
  const entities = useStore((s) => s.entities);
  const clusters = useMemo(() => {
    const names = Object.values(entities).filter((e) => e.type === "character").map((e) => e.visualMetadata?.cluster);
    return [...new Set(names)].filter((c): c is string => !!c).sort();
  }, [entities]);
  const shown = clusters.includes(cluster) ? cluster : "";
  const filter = useMemo(
    () => (e: Entity) => e.type === "character" && (!shown || e.visualMetadata?.cluster === shown),
    [shown],
  );
  return (
    <div className="graph-page">
      <div className="toolbar">
        <select aria-label="Group shown" value={shown} onChange={(e) => setCluster(e.target.value)}>
          <option value="">Everyone</option>
          {clusters.map((c) => <option key={c}>{c}</option>)}
        </select>
        <span className="faint mono hint">Drag to arrange. Click someone to focus on their ties.</span>
        <NewEntityButton types={["character"]} patch={shown ? { visualMetadata: { cluster: shown } } : undefined} />
      </div>
      <GraphView key={shown} id="people" entityFilter={filter} empty="No characters yet. Add two, then drag between them to connect them." />
    </div>
  );
}

export function FactionsView() {
  return (
    <div className="graph-page">
      <div className="toolbar">
        <span className="faint mono hint">Drag to arrange. Click one to focus on its ties.</span>
        <NewEntityButton types={FACTION_TYPES} />
      </div>
      <GraphView id="factions" entityFilter={isFaction} empty="No groups yet. Add the families, governments, crews and faiths that pull on your story." />
    </div>
  );
}

export function CosmologyView() {
  const [showQuestions, setShowQuestions] = useState(true);
  const filter = useMemo(
    () => (e: Entity) => COSMOLOGY_TYPES.includes(e.type) && (showQuestions || e.status !== "unresolved"),
    [showQuestions],
  );
  return (
    <div className="graph-page">
      <div className="toolbar">
        <label className="check">
          <input type="checkbox" checked={showQuestions} onChange={(e) => setShowQuestions(e.target.checked)} />
          Show unresolved entries
        </label>
        <NewEntityButton types={COSMOLOGY_TYPES} />
      </div>
      <GraphView id="cosmology" entityFilter={filter} empty="Nothing here yet. Add the forces, peoples and places your world runs on." />
    </div>
  );
}

export function RegionsView() {
  const mapImage = useStore((s) => s.mapImage);
  const setMapImage = useStore((s) => s.setMapImage);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (f: File) => {
    try { setMapImage(await loadMapImage(f)); } catch { alert("That file could not be read as an image."); }
  };

  return (
    <div className="graph-page">
      <div className="toolbar">
        <button className="btn" onClick={() => fileRef.current?.click()}>{mapImage ? "Change map image" : "Add a map image"}</button>
        {mapImage && <button className="btn danger" onClick={() => setMapImage(null)}>Remove map image</button>}
        <span className="faint mono hint">
          {mapImage ? "Drag the markers into place. Scroll to zoom." : "Use a drawn map as the background, or just arrange the markers."}
        </span>
        <NewEntityButton types={MAP_TYPES} />
        <input ref={fileRef} type="file" accept="image/*" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
      </div>
      <GraphView id="map" entityFilter={isOnMap} backgroundImage={mapImage} empty="No places yet. Add regions and locations, then drag them into position." />
    </div>
  );
}
