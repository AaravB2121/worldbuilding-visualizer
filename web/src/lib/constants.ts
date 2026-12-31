import type { EntityType, TabDef } from "../data/types";

export const TABS: TabDef[] = [
  { id: "dashboard", label: "Dashboard", group: "Overview" },
  { id: "characters", label: "Characters", group: "People" },
  { id: "relationships", label: "Relationships", group: "People" },
  { id: "factions", label: "Factions", group: "People" },
  { id: "regions", label: "Map", group: "World" },
  { id: "locations", label: "Locations", group: "World" },
  { id: "cosmology", label: "Cosmology", group: "World" },
  { id: "species", label: "Species & Bloodlines", group: "World" },
  { id: "religions", label: "Religions", group: "World" },
  { id: "powers", label: "Power Systems", group: "World" },
  { id: "lore", label: "Items & Themes", group: "World" },
  { id: "timeline", label: "Timeline", group: "Story" },
  { id: "plot", label: "Plot & Scenes", group: "Story" },
  { id: "writing", label: "Writing", group: "Story" },
  { id: "questions", label: "Open Questions", group: "Story" },
  { id: "sources", label: "Sources", group: "Story" },
  { id: "history", label: "Version History", group: "Story" },
];

export const TAB_GROUPS = ["Overview", "People", "World", "Story"];

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  character: "Character", faction: "Faction", house: "House", government: "Government",
  religion: "Religion", god: "Deity", divineForce: "Cosmic force", species: "Species",
  bloodline: "Bloodline", location: "Location", region: "Region", power: "Power",
  artifact: "Artifact", creature: "Creature", resource: "Resource", theme: "Theme",
  openQuestion: "Open question", scene: "Scene", sourceDoc: "Source",
};

export const SCENE_FIELDS = [
  "act", "arc", "order", "pov", "location", "charactersPresent", "goal", "conflict", "emotionalMovement",
  "revealed", "concealed", "setup", "payoff", "timelinePosition", "draftNotes",
];

// Prompts a new entry starts with. Each one can be left empty or removed.
export const STARTER_FIELDS: Partial<Record<EntityType, string[]>> = {
  character: ["role", "wants", "fears", "wound", "secret", "arc", "voice"],
  faction: ["goal", "leader", "methods", "resources"],
  house: ["seat", "head", "reputation"],
  government: ["rules", "leader", "holdsPowerThrough"],
  religion: ["beliefs", "practices", "heresies"],
  god: ["domain", "worshippedBy", "price"],
  species: ["traits", "culture", "livesIn"],
  location: ["mood", "controlledBy", "sensoryDetails"],
  region: ["officialRuler", "actualRuler", "claimedBy"],
  power: ["source", "typicalUsers", "permits", "cost", "limitation", "counter", "legality", "secretTruth"],
  artifact: ["source", "typicalUsers", "permits", "cost", "limitation", "counter", "legality", "secretTruth"],
  openQuestion: ["options", "decideBy"],
  scene: SCENE_FIELDS,
};

// "charactersPresent" → "characters present"
export const fieldLabel = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
