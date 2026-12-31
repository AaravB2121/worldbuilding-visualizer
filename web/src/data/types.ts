// The data model. Every view reads these shapes, so an edit shows up everywhere.
// Records are linked by id, never by name, so anything can be renamed freely.

export type EntityType =
  | "character" | "faction" | "house" | "government" | "religion"
  | "god" | "divineForce" | "species" | "bloodline"
  | "location" | "region"
  | "power" | "artifact" | "creature" | "resource" | "theme"
  | "openQuestion" | "scene" | "sourceDoc";

// How settled an idea is.
export type Status = "canon" | "likely" | "option" | "unresolved" | "contradiction" | "archived";

export const STATUS_ORDER: Status[] = ["canon", "likely", "option", "unresolved", "contradiction", "archived"];

export const STATUS_META: Record<Status, { label: string; color: string; line: string; desc: string }> = {
  canon: { label: "Canon", color: "#b8902f", line: "solid", desc: "Settled." },
  likely: { label: "Likely", color: "#3f8159", line: "dashed", desc: "Preferred, but can still change." },
  option: { label: "Option", color: "#2f80c4", line: "dotted", desc: "One possible version among others." },
  unresolved: { label: "Unresolved", color: "#9159b3", line: "dotted", desc: "An open question." },
  contradiction: { label: "Contradiction", color: "#cf3b2c", line: "warning", desc: "Conflicts with another idea." },
  archived: { label: "Archived", color: "#6f6c7a", line: "muted", desc: "Kept, but no longer in use." },
};

export const SOURCE_KINDS = ["notes", "handwritten", "draft", "outline", "research", "other"] as const;

export interface SourceReference {
  sourceFile: string;
  page?: string;
  section?: string;
  excerpt?: string;
  kind?: string;
}

export type GraphId = "people" | "factions" | "cosmology" | "map";

export interface VisualMetadata {
  positions?: Partial<Record<GraphId, [number, number]>>; // where it sits in each graph
  color?: string;
  cluster?: string; // the group it is shown under
}

export interface Entity {
  id: string;
  type: EntityType;
  name: string;
  status: Status;
  aliases?: string[];
  shortSummary?: string;
  fullDescription?: string;
  tags?: string[];
  publicKnowledge?: string; // what the world believes
  secretKnowledge?: string; // the hidden truth
  privateNotes?: string; // for the author only
  sourceReferences?: SourceReference[];
  visualMetadata?: VisualMetadata;
  fields?: Record<string, string | string[]>; // anything else, by name
  createdAt: number;
  updatedAt: number;
}

export const RELATIONSHIP_LABELS = {
  other: "Connected", family: "Family", romantic: "Romance", friendship: "Friendship", alliance: "Alliance",
  rivalry: "Rivalry", betrayal: "Betrayal", mentorship: "Mentorship", manipulation: "Manipulation",
  bloodline: "Bloodline", vow: "Vow", contract: "Contract", possession: "Possession",
  secretControl: "Secret control", religiousAuthority: "Religious authority", territorialClaim: "Territorial claim",
  ideologicalInfluence: "Influence", openWarfare: "Open war", created: "Created", channels: "Draws power from",
  opposes: "Opposes", governs: "Governs",
} as const;

export type RelationshipType = keyof typeof RELATIONSHIP_LABELS;

export interface Relationship {
  id: string;
  sourceId: string;
  targetId: string;
  relationshipType: RelationshipType;
  label?: string;
  direction: "directed" | "mutual";
  status: Status;
}

export interface WorldEvent {
  id: string;
  title: string;
  summary?: string;
  participants?: string[]; // entity ids
  locations?: string[];
  factions?: string[];
  relativeOrder: number; // position on the timeline; no exact date needed
  era?: string;
  status: Status;
  branchId?: string; // name shared by alternate versions of the same event
  kind: "historical" | "plot";
}

export interface ProjectData {
  entities: Entity[];
  relationships: Relationship[];
  events: WorldEvent[];
  meta: {
    version: number;
    title: string;
    exportedAt?: number;
    writing?: string; // HTML from the Writing tab
    mapImage?: string; // image data URL behind the map
  };
}

export interface TabDef { id: string; label: string; group: string }
