import { useCallback } from "react";
import { BaseEdge, useStore, type EdgeProps, type Node } from "reactflow";

interface Point { x: number; y: number }

const middle = (n: Node): Point => ({
  x: (n.positionAbsolute?.x ?? 0) + (n.width ?? 0) / 2,
  y: (n.positionAbsolute?.y ?? 0) + (n.height ?? 0) / 2,
});

// Where the line from the middle of a node towards a point leaves the node.
function border(n: Node, towards: Point): Point {
  const c = middle(n);
  const dx = towards.x - c.x, dy = towards.y - c.y;
  if (!dx && !dy) return c;
  const scale = Math.min(
    dx ? ((n.width ?? 0) / 2 + 4) / Math.abs(dx) : Infinity,
    dy ? ((n.height ?? 0) / 2 + 4) / Math.abs(dy) : Infinity,
  );
  return { x: c.x + dx * scale, y: c.y + dy * scale };
}

// A gentle curve that takes the shortest way between two entries, whichever side
// that is, instead of always leaving from the bottom and arriving at the top.
export function FloatingEdge({ source, target, data, ...rest }: EdgeProps<{ bend: number }>) {
  const from = useStore(useCallback((s) => s.nodeInternals.get(source), [source]));
  const to = useStore(useCallback((s) => s.nodeInternals.get(target), [target]));
  if (!from?.width || !to?.width) return null;

  const a = middle(from), b = middle(to);
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = data?.bend ?? 0;
  const side = (n % 2 ? -1 : 1) * (source < target ? 1 : -1);
  const push = side * (Math.min(30, length * 0.1) + Math.floor(n / 2) * 40 + (n ? 18 : 0));
  const control = {
    x: (a.x + b.x) / 2 - ((b.y - a.y) / length) * push * 2,
    y: (a.y + b.y) / 2 + ((b.x - a.x) / length) * push * 2,
  };
  const start = border(from, control), end = border(to, control);

  return (
    <BaseEdge
      id={rest.id}
      path={`M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`}
      labelX={(start.x + 2 * control.x + end.x) / 4}
      labelY={(start.y + 2 * control.y + end.y) / 4}
      label={rest.label}
      labelStyle={rest.labelStyle}
      labelBgStyle={rest.labelBgStyle}
      style={rest.style}
      markerEnd={rest.markerEnd}
      interactionWidth={18}
    />
  );
}
