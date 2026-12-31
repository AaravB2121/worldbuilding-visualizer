# World file format

A world is one JSON file: `world.json` in the *My World* folder, or the file that *Export* gives you. You can write one by hand or with a script, then open it with *New / open*. Entries the app can't read are left out, and it tells you how many.

```json
{
  "entities": [
    {
      "id": "wren",
      "type": "character",
      "name": "Wren Addery",
      "status": "canon",
      "shortSummary": "Maps the seabed one walk at a time.",
      "visualMetadata": { "cluster": "The Addery boathouse", "color": "#1f8f8a" },
      "fields": { "wants": "To find her brother" }
    },
    { "id": "tobin", "type": "character", "name": "Tobin Addery" }
  ],
  "relationships": [
    { "id": "rel-1", "sourceId": "wren", "targetId": "tobin", "relationshipType": "family", "label": "still looking for him" }
  ],
  "events": [
    { "id": "event-1", "title": "Tobin does not come back", "kind": "historical", "era": "Last year", "relativeOrder": 1, "participants": ["wren", "tobin"] }
  ],
  "meta": { "title": "Saltmere" }
}
```

Links always use an `id`, never a name, so names can change freely. The definitions are in [`web/src/data/types.ts`](../web/src/data/types.ts).

## Entities

Required: `id`, `type`, `name`.

- `type`: `character`, `faction`, `house`, `government`, `religion`, `god`, `divineForce`, `species`, `bloodline`, `location`, `region`, `power`, `artifact`, `creature`, `resource`, `theme`, `openQuestion`, `scene`, `sourceDoc`
- `status`: `canon`, `likely`, `option` (the default), `unresolved`, `contradiction`, `archived`
- Text: `shortSummary`, `fullDescription`, `publicKnowledge`, `secretKnowledge`, `privateNotes`
- Lists: `aliases`, `tags`, `sourceReferences`
- `visualMetadata`: `cluster` is the group, `color` is a hex color, and `positions` holds its place in each graph (`people`, `factions`, `cosmology`, `map`) as `[x, y]`
- `fields`: any other details, by name. Scenes use `act`, `arc`, `order`, `pov`, `goal`, `conflict` and others here. The Power Systems table reads `source`, `typicalUsers`, `permits`, `cost`, `limitation`, `counter`, `legality` and `secretTruth`.
- `sourceText`: on a `sourceDoc`, the text of the file that was added

## Relationships

Required: `sourceId`, `targetId`. Optional: `relationshipType` (listed in `types.ts`), `label`, `status`, and `direction` (`directed`, the default, or `mutual`).

## Events

Required: `title`. `relativeOrder` sets the position on the timeline, `era` is free text, and `kind` is `plot` or `historical`. `participants`, `factions` and `locations` hold entity ids. Events that share a `branchId` are alternate versions of the same moment.

## Meta

`title` is the world's name, `writing` is the Writing tab as simple HTML, and `mapImage` is the map picture as a data URL. `ai` is there only once an AI has been used: which paragraphs it has read, which texts to skip, its questions, and the changes waiting for approval. It never holds an API key.
