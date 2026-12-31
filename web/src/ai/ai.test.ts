import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { sampleWorld } from "../data/sample";
import { readTextFile } from "../lib/readFile";
import type { World } from "../store/store";
import { applyChanges, applyOne, parseChanges } from "./changes";
import { describeJob } from "./guide";
import { evidence, finishJob, htmlToText, isQuoted, nextJob } from "./texts";

const table = <T extends { id: string }>(l: T[]) => Object.fromEntries(l.map((x) => [x.id, x]));
function start(writing = "", sample = false): World {
  const d = sample ? sampleWorld() : { entities: [], relationships: [], events: [], meta: { title: "", version: 1 } };
  return {
    entities: table(d.entities), relationships: table(d.relationships), events: table(d.events),
    title: "T", writing, mapImage: null, ai: { read: {}, skip: [], questions: [], held: [] },
  };
}
const auto = { check: false, sourceTitle: "Writing tab" };

describe("reading", () => {
  it("turns the Writing tab into plain paragraphs", () => {
    expect(htmlToText("<div>A &amp; B</div><ul><li>one</li><li>two&nbsp;</li></ul>").split(/\n+/).filter(Boolean)).toEqual(["A & B", "one", "two "]);
  });
  it("hands out only what is new, in parts, and respects unticked texts", () => {
    let w = start("<div>First note.</div><div>Second note.</div>");
    const one = nextJob(w, 5)!;
    expect(one.part).toMatchObject({ body: "First note.", left: 12 });
    w = finishJob(w, one);
    const two = nextJob(w, 5)!;
    expect(two.part).toMatchObject({ body: "Second note.", before: "First note.", left: 0 });
    w = finishJob(w, two);
    expect(nextJob(w, 5)).toBeNull();
    w = { ...w, writing: w.writing.replace("First", "Changed") };
    expect(nextJob(w, 5)!.part!.body).toBe("Changed note.");
    expect(nextJob({ ...w, ai: { ...w.ai, skip: ["writing"] } }, 5)).toBeNull();
  });
  it("cuts text that has no line breaks without losing any", () => {
    let w = start(`<div>${"A sentence here. ".repeat(1500)}</div>`);
    let all = "";
    for (let j = nextJob(w, 9000); j; j = nextJob(w, 9000)) { all += j.part!.body; w = finishJob(w, j); if (all.length > 30000) break; }
    expect(all.replace(/\s/g, "").length).toBeLessThanOrEqual("Asentencehere.".length * 1500);
    expect(all).toContain("A sentence here.");
  });
  it("recognizes real quotes only", () => {
    const e = evidence(start("<div>Wren’s brother  walked <b>out</b> — and never came back.</div>"));
    expect(isQuoted("Wren's brother walked out - and", e)).toBe(true);
    expect(isQuoted("“Wren’s brother … never came back.”", e)).toBe(true);
    for (const bad of ["Wren's sister walked out", "", undefined, "…", "a"]) expect(isQuoted(bad, e)).toBe(false);
  });
  it("never shows the AI the author's private notes", () => {
    const w = start("<div>Wren walks.</div>", true);
    w.entities.wren = { ...w.entities.wren, privateNotes: "TOP SECRET" };
    const text = describeJob(w, nextJob(w, 9000)!);
    expect(text).toContain("Wren Addery");
    expect(text).not.toContain("TOP SECRET");
  });
});

describe("changes", () => {
  it("reads replies with prose, code fences and a cut-off end", () => {
    const r = parseChanges('Sure!\n```json\n{"op":"entry","id":"a"}\n  {"op":"link"},\n{"op":"ent');
    expect(r.changes.map((c) => c.op)).toEqual(["entry", "link"]);
    expect(r.done).toBe(false);
    expect(parseChanges('{"op":"done"}').done).toBe(true);
  });
  it("fills several tabs from one reply, and links by name or id", () => {
    const w = start("<div>Mara Voss runs the ferry. Her brother Ilan burned it last winter.</div>");
    const { world, outcomes } = applyChanges(w, [
      { op: "entry", id: "mara", type: "character", name: "Mara Voss", status: "canon", group: "Ferry", details: { role: "Runs the ferry", odd: "x" }, quote: "Mara Voss runs the ferry" },
      { op: "entry", id: "ilan", type: "character", name: "Ilan", status: "canon", group: "Ferry", quote: "Her brother Ilan" },
      { op: "link", from: "ilan", to: "Mara Voss", type: "family", label: "her brother", quote: "Her brother Ilan" },
      { op: "event", title: "The ferry burns", kind: "historical", era: "Last winter", people: ["ilan", "nobody"], quote: "burned it last winter" },
    ], auto);
    expect(outcomes.map((o) => [o.state, o.tab])).toEqual([["applied", "characters"], ["applied", "characters"], ["applied", "relationships"], ["applied", "timeline"]]);
    expect(world.entities.mara.fields).toMatchObject({ role: "Runs the ferry", odd: "x", fears: "" });
    expect(world.entities.mara.sourceReferences).toEqual([{ sourceFile: "Writing tab", excerpt: "Mara Voss runs the ferry" }]);
    expect(world.entities.ilan.visualMetadata?.color).toBe(world.entities.mara.visualMetadata?.color);
    expect(Object.values(world.relationships)).toMatchObject([{ sourceId: "ilan", targetId: "mara", relationshipType: "family" }]);
    expect(Object.values(world.events)[0].participants).toEqual(["ilan"]);
  });
  it("holds changes whose quote is not the author's, and what builds on them", () => {
    const w = start("<div>Mara runs the ferry.</div>");
    const { world, outcomes } = applyChanges(w, [
      { op: "entry", id: "mara", type: "character", name: "Mara", quote: "Mara runs the ferry" },
      { op: "entry", id: "zed", type: "character", name: "Zed", quote: "Zed is a dragon" },
      { op: "link", from: "zed", to: "mara", type: "rivalry", quote: "Mara runs the ferry" },
    ], auto);
    expect(outcomes.map((o) => o.state)).toEqual(["applied", "held", "held"]);
    expect(Object.keys(world.entities)).toEqual(["mara"]);
    expect(world.ai.held).toHaveLength(2);
  });
  it("holds everything when the author wants to check first", () => {
    const { world, outcomes } = applyChanges(start("<div>Mara runs.</div>"), [{ op: "entry", type: "character", name: "Mara", quote: "Mara runs" }], { ...auto, check: true });
    expect(outcomes[0].state).toBe("held");
    expect(world.entities).toEqual({});
  });
  it("cannot touch sources, writing, private notes, or delete an entry", () => {
    const w = start("<div>note text</div>", true);
    const doc = { ...w.entities.wren, id: "doc", type: "sourceDoc" as const, name: "Draft", sourceText: "mine" };
    w.entities.doc = doc;
    const quote = "note text";
    const { world } = applyChanges(w, [
      { op: "entry", id: "doc", summary: "x", quote }, { op: "merge", from: "doc", into: "wren", quote }, { op: "delete", id: "wren", quote },
      { op: "writing", text: "x", quote }, { op: "entry", id: "wren", privateNotes: "x", sourceText: "x", summary: "Changed", quote },
    ], auto);
    expect(world.entities.doc).toBe(doc);
    expect(world.writing).toBe(w.writing);
    expect(world.entities.wren).toMatchObject({ shortSummary: "Changed" });
    expect(world.entities.wren.sourceText).toBeUndefined();
    expect(world.entities.wren.privateNotes).toBeUndefined();
  });
  it("merges two entries without losing links or text", () => {
    const w = start("", true);
    const before = Object.values(w.relationships).filter((r) => [r.sourceId, r.targetId].includes("ione")).length;
    expect(before).toBeGreaterThan(0);
    const r = applyOne(w, { op: "merge", from: "ione", into: "tobin" }, "x");
    if ("skip" in r) throw new Error(r.skip);
    expect(r.world.entities.ione.status).toBe("archived");
    expect(r.world.entities.tobin.aliases).toContain("Ione");
    expect(Object.values(r.world.relationships).some((x) => [x.sourceId, x.targetId].includes("ione") || x.sourceId === x.targetId)).toBe(false);
    expect(Object.values(r.world.events).some((e) => e.participants?.includes("ione"))).toBe(false);
  });
  it("places events, and keeps the timeline numbered", () => {
    const w = start("", true);
    const second = Object.values(w.events)[1];
    const r = applyOne(w, { op: "event", title: "Between", after: Object.values(w.events)[0].id }, "x");
    if ("skip" in r) throw new Error(r.skip);
    const order = Object.values(r.world.events).sort((a, b) => a.relativeOrder - b.relativeOrder);
    expect(order[1].title).toBe("Between");
    expect(order[2].id).toBe(second.id);
    expect(order.map((e) => e.relativeOrder)).toEqual(order.map((_, i) => i + 1));
  });
  it("lets one reply place a new event after another new one", () => {
    const say = (id: string, more = {}) => ({ op: "event", id, title: `The ${id}`, quote: "It happened", ...more });
    const { world } = applyChanges(start("<div>It happened.</div>"), [say("fire"), say("flood"), say("feast", { after: "fire" })], auto);
    expect(Object.values(world.events).sort((a, b) => a.relativeOrder - b.relativeOrder).map((e) => e.id)).toEqual(["fire", "feast", "flood"]);
  });
  it("asks each question once, and drops it when its answer has been read", () => {
    const q = { op: "question", text: "Is Ilan alive?", options: ["Yes", "No"] };
    let { world, asked } = applyChanges(start(), [q, q], auto);
    expect(asked).toBe(1);
    expect(nextJob(world, 100)).toBeNull();
    world = { ...world, ai: { ...world.ai, questions: world.ai.questions.map((x) => ({ ...x, answer: "Ilan is alive" })) } };
    const job = nextJob(world, 100)!;
    expect(describeJob(world, job)).toContain("Answer: Ilan is alive");
    const r = applyChanges(world, [{ op: "entry", type: "character", name: "Ilan", quote: "Ilan is alive" }], { ...auto, answers: job.answers });
    expect(r.outcomes[0].state).toBe("applied");
    expect(finishJob(r.world, job).ai.questions).toEqual([]);
  });
  it("survives junk", () => {
    const junk = [{ op: "entry" }, { op: "entry", id: 5, details: [1] }, { op: "link", from: {}, to: null }, { op: "event", people: "x" }, { op: "entry", name: "__proto__", type: "constructor" }, { op: "question" }];
    expect(applyChanges(start("", true), junk, auto).outcomes.every((o) => o.state === "skipped")).toBe(true);
  });
});

describe("files", () => {
  function zip(name: string, text: string): Uint8Array<ArrayBuffer> {
    const packed = deflateRawSync(Buffer.from(text)), n = Buffer.from(name);
    const local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(n.length, 26);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(packed.length, 20); dir.writeUInt16LE(n.length, 28);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + n.length + packed.length, 16);
    return new Uint8Array(Buffer.concat([local, n, packed, dir, n, end]));
  }
  const word = '<w:document><w:p><w:r><w:t xml:space="preserve">Mara &amp; </w:t></w:r><w:r><w:t>Ilan</w:t><w:tab/></w:r></w:p><w:p><w:del><w:delText>gone</w:delText></w:del><w:t>Two</w:t></w:p></w:document>';
  it("reads Word, OpenDocument and old text encodings", async () => {
    expect(await readTextFile(new File([zip("word/document.xml", word)], "a.docx"))).toBe("Mara & Ilan\t\nTwo");
    expect(await readTextFile(new File([zip("content.xml", "<x>no</x><office:text><text:p>One<text:s/>1</text:p><text:h>Two</text:h></office:text>")], "a.odt"))).toBe("One 1\nTwo");
    expect(await readTextFile(new File([new Uint8Array([0x63, 0x61, 0x66, 0xe9])], "a.txt"))).toBe("café");
  });
  it("explains what it cannot read", async () => {
    await expect(readTextFile(new File(["x"], "a.pdf"))).rejects.toThrow("Only Word");
    await expect(readTextFile(new File(["x"], "a.docx"))).rejects.toThrow("could not be opened");
    await expect(readTextFile(new File(["  "], "a.txt"))).rejects.toThrow("no text");
  });
});
