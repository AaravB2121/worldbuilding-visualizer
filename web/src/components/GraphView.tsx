import { useCallback, useEffect, useMemo } from "react";
import ReactFlow, {
  Background, Controls, MarkerType,
  useEdgesState, useNodesState,
  type Connection, type Edge, type Node, type NodeProps, type NodeMouseHandler, type NodeDragHandler,
} from "reactflow";
import { useStore } from "../store/store";
import { FloatingEdge } from "./FloatingEdge";
import { displayColor } from "../lib/colors";
import { RELATIONSHIP_LABELS, STATUS_META, STATUS_ORDER, type Entity, type GraphId, type Relationship } from "../data/types";

interface Props {
  id: GraphId;
  entityFilter: (e: Entity) => boolean;
  relFilter?: (r: Relationship) => boolean;
  empty: string;
  backgroundImage?: string | null;
}

const COL_W = 270;
const ROW_H = 84;
const MAP_NODE = "map-image";

// The map picture is part of the canvas, so it pans and zooms with the markers.
function MapImage({ data }: NodeProps<{ src: string }>) {
  return <img src={data.src} alt="" draggable={false} style={{ width: 1200, display: "block", opacity: 0.8, borderRadius: 6 }} />;
}
const nodeTypes = { mapImage: MapImage };
const edgeTypes = { floating: FloatingEdge };

// Saved positions first; everything else in columns by group, below what is placed.
function layout(id: GraphId, entities: Entity[]): Record<string, { x: number; y: number }> {
  const groups: Record<string, Entity[]> = {};
  const pos: Record<string, { x: number; y: number }> = {};
  let top = 50;
  for (const e of entities) {
    const spot = e.visualMetadata?.positions?.[id];
    if (spot) {
      pos[e.id] = { x: spot[0], y: spot[1] };
      top = Math.max(top, spot[1] + 130);
      continue;
    }
    const k = e.visualMetadata?.cluster || e.type;
    (groups[k] ??= []).push(e);
  }
  Object.values(groups).forEach((list, col) => {
    list.forEach((e, row) => {
      pos[e.id] = { x: 40 + col * COL_W, y: top + row * ROW_H };
    });
  });
  return pos;
}

const edgeStyleFor = (r: Relationship): React.CSSProperties => {
  const m = STATUS_META[r.status];
  const base: React.CSSProperties = { stroke: m.color, strokeWidth: 1.6 };
  if (m.line === "dashed") base.strokeDasharray = "6 5";
  if (m.line === "dotted") base.strokeDasharray = "2 5";
  if (m.line === "warning") { base.strokeWidth = 2.4; base.stroke = "var(--st-contradiction)"; }
  if (m.line === "muted") base.opacity = 0.4;
  return base;
};

export function GraphView({ id, entityFilter, relFilter, empty, backgroundImage }: Props) {
  const entities = useStore((s) => s.entities);
  const relationships = useStore((s) => s.relationships);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const arrange = useStore((s) => s.arrange);
  const theme = useStore((s) => s.theme);
  const addRel = useStore((s) => s.addRelationship);
  const delRels = useStore((s) => s.deleteRelationships);

  const visibleEntities = useMemo(
    () => Object.values(entities).filter(entityFilter),
    [entities, entityFilter],
  );
  const visibleIds = useMemo(() => new Set(visibleEntities.map((e) => e.id)), [visibleEntities]);

  const visibleRels = useMemo(
    () => Object.values(relationships).filter(
      (r) => visibleIds.has(r.sourceId) && visibleIds.has(r.targetId) && (relFilter ? relFilter(r) : true),
    ),
    [relationships, visibleIds, relFilter],
  );

  // connected set for focus highlighting
  const connected = useMemo(() => {
    if (!selectedId || !visibleIds.has(selectedId)) return null;
    const set = new Set<string>([selectedId]);
    for (const r of visibleRels) {
      if (r.sourceId === selectedId) set.add(r.targetId);
      if (r.targetId === selectedId) set.add(r.sourceId);
    }
    return set;
  }, [selectedId, visibleRels, visibleIds]);

  const computeNodes = useCallback((): Node[] => {
    const spots = layout(id, visibleEntities);
    const map: Node[] = backgroundImage
      ? [{ id: MAP_NODE, type: "mapImage", position: { x: 0, y: 0 }, data: { src: backgroundImage }, draggable: false, selectable: false, connectable: false, deletable: false, focusable: false, zIndex: -1, style: { pointerEvents: "none" } }]
      : [];
    return map.concat(visibleEntities.map((e): Node => {
      const color = displayColor(e.visualMetadata?.color);
      const dim = connected ? !connected.has(e.id) : false;
      return {
        id: e.id,
        deletable: false, // Delete removes a selected line, never an entry
        position: spots[e.id],
        data: { label: e.name },
        style: {
          background: "var(--panel)",
          color: "var(--bone)",
          border: `1px solid ${color}`,
          borderLeft: `3px solid ${color}`,
          borderRadius: 9,
          fontFamily: "var(--display)",
          fontSize: 12,
          padding: "6px 10px",
          width: 150,
          opacity: dim ? 0.22 : 1,
          boxShadow: e.id === selectedId ? `0 0 0 2px var(--gold)` : "none",
        },
      };
    }));
  }, [id, visibleEntities, connected, selectedId, backgroundImage]);

  const computeEdges = useCallback((): Edge[] => {
    const seen: Record<string, number> = {}; // several ties between the same two bend apart
    return visibleRels.map((r) => {
      const pair = [r.sourceId, r.targetId].sort().join(" ");
      const bend = (seen[pair] = (seen[pair] ?? -1) + 1);
      const dim = connected ? !(connected.has(r.sourceId) && connected.has(r.targetId)) : false;
      const style = edgeStyleFor(r);
      return {
        id: r.id,
        type: "floating",
        data: { bend },
        source: r.sourceId,
        target: r.targetId,
        label: r.label || (r.relationshipType === "other" ? undefined : RELATIONSHIP_LABELS[r.relationshipType]),
        labelStyle: { fill: "var(--ash)", fontFamily: "var(--mono)", fontSize: 9.5, opacity: dim ? 0.15 : 1 },
        labelBgStyle: { fill: "var(--void)", fillOpacity: 0.85 },
        style: { ...style, opacity: dim ? 0.08 : (style.opacity ?? 0.8) },
        markerEnd: r.direction === "directed" ? { type: MarkerType.ArrowClosed, color: String(style.stroke) } : undefined,
      };
    });
  }, [visibleRels, connected]);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  useEffect(() => { setNodes(computeNodes()); }, [computeNodes, setNodes]);
  useEffect(() => { setEdges(computeEdges()); }, [computeEdges, setEdges]);

  const onNodeClick: NodeMouseHandler = useCallback((_, n) => { if (n.id !== MAP_NODE) select(n.id); }, [select]);
  const onNodeDragStop: NodeDragHandler = useCallback((_, moved) => {
    // Remember where everything is, so placing one entry does not shift the rest.
    const spots: Record<string, [number, number]> = {};
    for (const n of nodes) {
      if (n.id === MAP_NODE) continue;
      const at = n.id === moved.id ? moved.position : n.position;
      spots[n.id] = [Math.round(at.x), Math.round(at.y)];
    }
    arrange(id, spots);
  }, [arrange, id, nodes]);

  // Drag from one node's handle to another to create a relationship (starts as an
  // editable Option); then select the source node to label it in the inspector.
  const onConnect = useCallback((c: Connection) => {
    if (c.source && c.target && c.source !== c.target) {
      addRel(c.source, c.target);
      select(c.source);
    }
  }, [addRel, select]);

  // Select an edge and press Delete/Backspace to remove the relationship.
  const onEdgesDelete = useCallback((deleted: Edge[]) => {
    delRels(deleted.map((e) => e.id));
  }, [delRels]);

  return (
    <div className="graph-wrap">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        onEdgesDelete={onEdgesDelete}
        deleteKeyCode={["Backspace", "Delete"]}
        onPaneClick={() => select(null)}
        connectionLineStyle={{ stroke: "var(--gold)", strokeWidth: 2 }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ maxZoom: 1.1, padding: 0.12 }}
        minZoom={0.2}
      >
        {!backgroundImage && <Background color={theme === "dark" ? "#26262f" : "#d8d3c5"} gap={26} />}
        <Controls showInteractive={false} />
      </ReactFlow>
      {visibleEntities.length === 0 && <p className="graph-empty">{empty}</p>}
      {visibleEntities.length > 0 && (
        <div className="legend">
          {STATUS_ORDER.map((s) => (
            <span key={s}><i style={{ borderColor: STATUS_META[s].color }} /> {STATUS_META[s].label}</span>
          ))}
          <span className="faint" style={{ fontStyle: "italic" }}>
            Drag from a dot to link two entries. Click a line and press Delete to remove it.
          </span>
        </div>
      )}
    </div>
  );
}
