import { useStore } from "../store/store";
import type { Entity, EntityType } from "../data/types";
import { ENTITY_TYPE_LABELS } from "../lib/constants";

// One button for a single type, a short menu when a view shows several.
export function NewEntityButton({ types, patch }: { types: EntityType[]; patch?: Partial<Entity> }) {
  const newEntity = useStore((s) => s.newEntity);
  if (types.length === 1) {
    return <button className="btn primary" onClick={() => newEntity(types[0], patch)}>+ New {ENTITY_TYPE_LABELS[types[0]].toLowerCase()}</button>;
  }
  return (
    <select className="new-menu" aria-label="Add new" value="" onChange={(e) => newEntity(e.target.value as EntityType, patch)}>
      <option value="" disabled>+ New…</option>
      {types.map((t) => <option key={t} value={t}>{ENTITY_TYPE_LABELS[t]}</option>)}
    </select>
  );
}
