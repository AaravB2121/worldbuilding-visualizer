// The example world: Saltmere, a harbor town whose sea walks out for nine days a
// year. Invented for this app, and free to reuse. It shows each tab in use, with
// some ideas settled and others deliberately left open.
import type { Entity, EntityType, ProjectData, Relationship, RelationshipType, Status, VisualMetadata, WorldEvent } from "./types";
import { PALETTE } from "../lib/colors";
import { SCENE_FIELDS } from "../lib/constants";

const color = Object.fromEntries(PALETTE.map((c) => [c.name.toLowerCase(), c.hex]));

export function sampleWorld(): ProjectData {
  const now = Date.now();
  const entities: Entity[] = [];
  const relationships: Relationship[] = [];
  const events: WorldEvent[] = [];

  const add = (id: string, type: EntityType, name: string, shortSummary: string, more: Partial<Entity> & { group?: string; hue?: string; at?: NonNullable<VisualMetadata["positions"]> } = {}) => {
    const { group, hue, at, ...rest } = more;
    entities.push({
      id, type, name, shortSummary, status: "canon", createdAt: now, updatedAt: now,
      visualMetadata: { cluster: group, color: hue ? color[hue] : undefined, positions: at },
      ...rest,
    });
  };
  const tie = (sourceId: string, targetId: string, relationshipType: RelationshipType, label: string, status: Status = "canon", mutual = false) =>
    relationships.push({ id: `rel-${relationships.length + 1}`, sourceId, targetId, relationshipType, label, status, direction: mutual ? "mutual" : "directed" });
  const event = (title: string, era: string, kind: WorldEvent["kind"], summary: string, more: Partial<WorldEvent> = {}) =>
    events.push({ id: `event-${events.length + 1}`, title, era, kind, summary, status: "canon", relativeOrder: events.length + 1, ...more });
  const scene = (id: string, name: string, order: number, act: string, arc: string, fields: Record<string, string>, status: Status = "likely") =>
    add(id, "scene", name, "", { status, hue: arc === "The missing" ? "teal" : "gold", fields: { ...Object.fromEntries(SCENE_FIELDS.map((k) => [k, ""])), act, arc, order: String(order), ...fields } });

  // ── People ──
  add("wren", "character", "Wren Addery", "A salvager’s daughter who maps the seabed one walk at a time.", {
    group: "The Addery boathouse", hue: "teal", at: { people: [340, 230] }, tags: ["lead"], aliases: ["The Chart Girl"],
    fullDescription: "Seventeen walks behind her and she still counts her steps. Wren keeps the only honest map of the seabed, and has started to notice that it does not match itself from year to year.",
    fields: { role: "Lead", wants: "To find where her brother’s footprints stop", fears: "That he chose not to come back", secret: "She has been redrawing the map to hide how much the road has moved", voice: "Short sentences. Measures things when nervous." },
  });
  add("tobin", "character", "Tobin Addery", "Walked out on the ninth day and did not walk back.", {
    group: "The Addery boathouse", hue: "teal", at: { people: [430, 20] }, status: "unresolved",
    fields: { role: "The missing brother", secret: "He had been leaving food past the last marker for a year" },
    publicKnowledge: "Drowned when the sea came home.", secretKnowledge: "The bell was rung early that day.",
  });
  add("marguerite", "character", "Marguerite Addery", "Repairs boats for people who no longer speak to her.", {
    group: "The Addery boathouse", hue: "teal", at: { people: [40, 120] },
    fields: { role: "Mother", wants: "One child left in the house", wound: "She told Tobin to go", voice: "Asks questions she knows the answer to" },
  });
  add("oriel", "character", "Oriel Vance", "The Bellwarden. Decides when the sea is safe, and is always believed.", {
    group: "The Bell House", hue: "gold", at: { people: [780, 150] },
    fields: { role: "Antagonist, at first", wants: "To keep the town unafraid", fears: "Being asked for the ledger", secret: "Rang the bell an hour early the year Tobin vanished" },
    publicKnowledge: "Has never once misjudged the tide.", secretKnowledge: "The tide has been keeping its own time for six years.",
  });
  add("pell", "character", "Pell", "Apprentice at the Bell House, with an excellent memory and no tact.", {
    group: "The Bell House", hue: "gold", at: { people: [700, 430] },
    fields: { role: "Ally", wants: "To be told the truth on purpose, for once", secret: "Copied the ledger" },
  });
  add("ansel", "character", "Ansel Rook", "Buys what the sea leaves, and never asks which house it fell out of.", {
    group: "The Low Market", hue: "rose", at: { people: [60, 430] },
    fields: { role: "Tempter", wants: "The drowned town’s glass", voice: "Generous, precise about prices" },
  });
  add("ione", "character", "Ione", "Came up the sea road alone, dry to the knees, asking what year it was.", {
    group: "Past the last marker", hue: "violet", at: { people: [430, 500] }, status: "option",
    fields: { role: "The stranger", wants: "To get home before the ninth day", secret: "Her home is under the water, and it is not empty" },
    privateNotes: "Two versions: she is from the drowned town, or from a later Saltmere. Decide before writing Act II.",
  });

  tie("marguerite", "wren", "family", "won’t say what she did");
  tie("wren", "tobin", "family", "still looking for him");
  tie("oriel", "tobin", "betrayal", "rang the bell early");
  tie("oriel", "pell", "mentorship", "teaches all but the ledger");
  tie("pell", "wren", "friendship", "slips her the copied pages", "likely");
  tie("ansel", "wren", "manipulation", "pays for maps", "canon");
  tie("ione", "tobin", "other", "wears his coat", "option");
  tie("wren", "ione", "alliance", "guides her home", "likely", true);
  tie("ansel", "marguerite", "contract", "holds the boathouse debt");

  // ── Groups ──
  add("bellhouse", "faction", "The Bell House", "Keeps the bell, the markers, and the ledger of every tide.", {
    group: "The Bell House", hue: "gold", at: { factions: [380, 20] }, fields: { goal: "No panic, no matter what the sea does", leader: "Oriel Vance", methods: "Certainty", resources: "The bell, and the town’s trust" },
  });
  add("salvagers", "faction", "The Walkers", "Salvage crews who work the seabed while it is dry.", {
    group: "The Low Market", hue: "teal", at: { factions: [60, 190] }, fields: { goal: "Nine full days", methods: "Rope teams, chalk marks, luck" },
  });
  add("council", "government", "The Harbor Table", "Five families and one empty chair.", {
    group: "The Low Market", hue: "slate", at: { factions: [420, 330] }, fields: { rules: "Saltmere and the first mile of seabed", holdsPowerThrough: "Mooring rights" },
  });
  add("tidefaith", "religion", "The Returning", "Holds that the sea leaves in order to be thanked for coming back.", {
    group: "Past the last marker", hue: "blue", at: { factions: [720, 170] },
    fields: { beliefs: "Whatever the sea takes, it is keeping safe", practices: "A lamp in the seaward window for each of the missing", heresies: "That the missing could be asked to come home" },
  });
  tie("bellhouse", "salvagers", "governs", "says when they may walk");
  tie("council", "bellhouse", "alliance", "pays for its silence", "likely");
  tie("salvagers", "council", "opposes", "want the empty chair");
  tie("tidefaith", "bellhouse", "ideologicalInfluence", "blessed the first bell");

  // ── World ──
  add("deep", "divineForce", "The Tide-That-Leaves", "Not worshipped so much as waited for.", {
    group: "Past the last marker", hue: "blue", at: { cosmology: [360, 20] }, status: "unresolved", fields: { domain: "Departure", price: "It always takes one thing it was not offered" },
  });
  add("glassfolk", "species", "The Lamplit", "People seen in the windows of the drowned town, always from a distance.", {
    group: "Past the last marker", hue: "violet", at: { cosmology: [60, 230] }, status: "option",
    fields: { traits: "They never look up", livesIn: "Undermere" },
  });
  add("saltmere", "region", "Saltmere", "Steep streets, blue doors, and one very loud bell.", {
    group: "The harbor", hue: "gold", at: { map: [60, 210] }, fields: { officialRuler: "The Harbor Table", actualRuler: "The Bell House", claimedBy: "" },
  });
  add("seabed", "region", "The Nine-Day Road", "The seabed, when it is a road.", {
    group: "The seabed", hue: "teal", at: { map: [360, 260] }, fields: { officialRuler: "Nobody", actualRuler: "Whoever holds the rope", claimedBy: "The Harbor Table, for the first mile" },
  });
  add("belltower", "location", "The Bell Tower", "One hundred and twelve steps, and a locked room at eighty.", {
    group: "The harbor", hue: "gold", at: { map: [110, 40], cosmology: [1040, 40] }, fields: { mood: "Watchful", controlledBy: "The Bell House", sensoryDetails: "Cold brass, lamp oil, wind that hums a note too low" },
  });
  add("boathouse", "location", "The Addery Boathouse", "Half a home, half a hull.", {
    group: "The harbor", hue: "teal", at: { map: [40, 390], cosmology: [1040, 160] }, fields: { mood: "Held breath", controlledBy: "Ansel Rook, on paper", sensoryDetails: "Tar, sawdust, two cups set out for three people" },
  });
  add("lastmarker", "location", "The Last Marker", "An iron post, five miles out. Nobody agrees on who set it there.", {
    group: "The seabed", hue: "slate", at: { map: [620, 130], cosmology: [780, 120] }, fields: { mood: "Too quiet", sensoryDetails: "No gulls. Your own footprints, already filling" },
  });
  add("undermere", "location", "Undermere", "A town on the seabed with its lamps lit.", {
    group: "The seabed", hue: "violet", at: { map: [800, 330], cosmology: [500, 260] }, status: "likely", fields: { mood: "Homesick for somewhere you have never been", sensoryDetails: "Warm glass, dry hearths, clocks that agree with each other" },
  });
  tie("seabed", "saltmere", "other", "begins at the harbor steps");
  tie("lastmarker", "seabed", "other", "ends the mapped road");
  tie("undermere", "lastmarker", "other", "an hour beyond, some years", "likely");
  tie("deep", "undermere", "possession", "keeps it", "option");
  tie("glassfolk", "undermere", "other", "live in", "option");
  tie("deep", "glassfolk", "created", "or merely spared", "unresolved");

  add("tide-reading", "power", "Tide Reading", "Knowing the hour of the sea’s return by ear.", {
    hue: "gold", fields: { source: "Years of listening", typicalUsers: "Bellwardens", permits: "Calling the walk on or off", cost: "Hearing, eventually", limitation: "Has been wrong for six years", counter: "A written ledger", legality: "Bell House only", secretTruth: "Nobody living can still do it" },
  });
  add("chalk-ways", "power", "Chalk Ways", "Marks that hold a path still for as long as they last.", {
    hue: "teal", status: "likely", fields: { source: "Salt from the last marker", typicalUsers: "Walkers", permits: "Finding the same place twice", cost: "Forgetting a place you loved", limitation: "Rain", counter: "Rain", legality: "Tolerated", secretTruth: "The road moves back when nobody is looking" },
  });
  add("ledger", "artifact", "The Tide Ledger", "Every tide for two hundred years, in eleven hands.", {
    hue: "gold", fields: { source: "The first Bellwarden", typicalUsers: "Oriel Vance", permits: "Proving the bell was early", limitation: "The last six years are in pencil", legality: "Private", secretTruth: "The same tide is recorded twice, on two different days" },
  });
  add("seaglass", "resource", "Undermere Glass", "Window glass that stays warm.", { hue: "violet", tags: ["trade"] });
  add("theme-certainty", "theme", "Comfort and certainty", "A town would rather be reassured than right.", { hue: "slate" });
  add("theme-waiting", "theme", "Waiting as love", "When does keeping the lamp lit stop being for them?", { hue: "rose" });

  // ── Still open ──
  add("q-bell", "openQuestion", "Why did Oriel ring early?", "To save the crews, or to stop Tobin from coming back with proof?", {
    status: "unresolved", fields: { options: "Mercy with a cost. Or fear, dressed as mercy.", decideBy: "Before the tower scene" },
  });
  add("q-ione", "openQuestion", "Where is Ione from?", "The drowned town, or a Saltmere that has not happened yet.", { status: "unresolved", fields: { options: "Undermere. Or the future.", decideBy: "Act II" } });
  add("q-road", "openQuestion", "The road’s length does not add up", "Five miles in chapter one, seven in Tobin’s notes. A mistake, or a clue?", { status: "contradiction", fields: { options: "Fix it. Or make it the first sign that the road moves.", decideBy: "" } });

  // ── Story ──
  event("The first walk", "Two hundred years ago", "historical", "The sea leaves for nine days. Half the town goes to look.", { factions: ["tidefaith"], locations: ["seabed"] });
  event("The bell is cast", "The year after", "historical", "So that nobody is ever caught out there again.", { factions: ["bellhouse"], locations: ["belltower"] });
  event("The tide begins to slip", "Six years ago", "historical", "Minutes at first. The ledger goes to pencil.", { participants: ["oriel"] });
  event("Tobin does not come back", "Last year, ninth day", "historical", "The bell rings, the crews run, and one rope comes up light.", { participants: ["tobin", "wren", "oriel"], locations: ["lastmarker"] });
  event("A stranger on the road", "First day", "plot", "Ione walks in from the wrong direction, wearing a coat Wren mended.", { participants: ["ione", "wren"], locations: ["seabed"] });
  event("Pell brings the pages", "Third day", "plot", "The copied ledger shows an hour that should not be there.", { participants: ["pell", "wren"], locations: ["boathouse"], status: "likely" });
  event("Wren stays past the bell", "Ninth day", "plot", "She lets the sea come home without her, and finds Undermere’s lamps lit.", { participants: ["wren", "ione"], locations: ["undermere"], status: "option", branchId: "The ending" });
  event("Wren rings the bell herself", "Ninth day", "plot", "She climbs the tower, rings it true, and gives up the search to save the crews.", { participants: ["wren", "oriel"], locations: ["belltower"], status: "option", branchId: "The ending" });

  scene("sc-coat", "The coat", 1, "Act I", "The missing", { pov: "Wren", location: "The Nine-Day Road", charactersPresent: "Wren Addery, Ione", goal: "Finish the first mile before the crews churn it up", conflict: "A stranger is wearing her brother’s coat", emotionalMovement: "Routine to alarm", revealed: "The stitching is Wren’s own", concealed: "Ione does not know whose coat it is", setup: "The mended left cuff" });
  scene("sc-price", "What Ansel pays for", 2, "Act I", "The bell", { pov: "Wren", location: "The Low Market", charactersPresent: "Wren Addery, Ansel Rook", goal: "Sell last year’s map and keep the boathouse", conflict: "He wants this year’s, unfinished", emotionalMovement: "Pride to shame", concealed: "She has altered the map" }, "canon");
  scene("sc-pages", "Copied pages", 3, "Act II", "The bell", { pov: "Pell", location: "The Addery Boathouse", charactersPresent: "Pell, Wren Addery, Marguerite Addery", goal: "Tell someone the truth on purpose", conflict: "Marguerite already knew", emotionalMovement: "Relief to dread", revealed: "The bell was an hour early", payoff: "The locked room at step eighty" });
  scene("sc-tower", "Step eighty", 4, "Act III", "The bell", { pov: "Oriel", location: "The Bell Tower", charactersPresent: "Oriel Vance, Wren Addery", goal: "Keep the door shut until the sea is in", conflict: "Wren asks the one question nobody has", emotionalMovement: "Certainty to grief" }, "option");

  add("src-notebook", "sourceDoc", "Green notebook", "First ideas: the bell, the coat, the empty chair.", { sourceReferences: [{ sourceFile: "Green notebook", page: "4", kind: "handwritten", excerpt: "what if the sea just… left. politely." }] });

  return {
    entities, relationships, events,
    meta: {
      version: 1, title: "Saltmere",
      writing: "<h3>Opening</h3><div>On the first morning the sea was gone, and everyone in Saltmere pretended to be surprised.</div><div><br></div><div>Wren was already on the harbor steps with her boots on and the rope over her shoulder, counting. You had to count from the bottom step. If you counted from the top you got a different number, and she had stopped asking why.</div>",
    },
  };
}
