// Runs the AI helper: hands out the unread text, applies what comes back, and
// keeps what the AI screen shows. Nothing here runs until the author turns it on.
import { create } from "zustand";
import { useStore, worldOf, type World } from "../store/store";
import { readProject } from "../lib/project";
import { storage } from "../storage";
import { applyChanges, applyOne, parseChanges, type Outcome } from "./changes";
import { GUIDE, describeJob, describeWorld } from "./guide";
import { answerCall, ask, nextCall, type ToolCall } from "./server";
import { WRITING, finishJob, nextJob, storyTexts, unread, type Job } from "./texts";

export type Mode = "off" | "app" | "copy" | "key"; // through an AI app, by copy and paste, or directly
export interface Step { text: string; state: "now" | "done" | "error" }

interface AiRun {
  open: boolean;
  hidden: boolean; // the side button
  mode: Mode;
  check: boolean; // ask before every change
  busy: boolean;
  steps: Step[];
  outcomes: Outcome[];
  error: string;
  before: string | null; // the version saved before this run
  job: Job | null; // copy and paste: the part waiting for a reply
}

const pref = (key: string) => { try { return localStorage.getItem(`wv-ai-${key}`); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(`wv-ai-${key}`, value); } catch { /* private window */ } };

const saved = pref("mode");
export const useAi = create<AiRun>(() => ({
  open: false, hidden: pref("hidden") === "1", check: pref("check") === "1",
  mode: saved === "copy" || (storage.kind === "file" && (saved === "app" || saved === "key")) ? saved : "off",
  busy: false, steps: [], outcomes: [], error: "", before: null, job: null,
}));
const { getState: get, setState: set } = useAi;

const PART = 24_000; // characters handed over at a time
const SMALLEST = 3_000;
const world = (): World => worldOf(useStore.getState());

export function setMode(mode: Mode) {
  stop();
  keep("mode", mode);
  set({ mode, error: "", job: null });
}
export const setCheck = (check: boolean) => { keep("check", check ? "1" : "0"); set({ check }); };
export const setHidden = (hidden: boolean) => { keep("hidden", hidden ? "1" : "0"); set({ hidden, open: false }); };

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function step(text: string, state: Step["state"] = "now") {
  set((s) => ({ steps: [...s.steps.map((x): Step => (x.state === "now" ? { ...x, state: "done" } : x)), { text, state }].slice(-40) }));
}
const restep = (text: string) => set((s) => ({ steps: s.steps.map((x) => (x.state === "now" ? { ...x, text } : x)) }));
function fail(message: string) {
  set((s) => ({ error: message, steps: s.steps.map((x): Step => (x.state === "now" ? { ...x, state: "error" } : x)) }));
}

// A version is saved before an AI changes anything. If that fails, nothing runs.
// Sending answers carries on the same update, so it can be put back as a whole.
async function begin() {
  if (get().before && !nextJob(world(), PART)?.part) { set({ error: "" }); return; }
  set({ steps: [], outcomes: [], error: "", before: null });
  step("Saving a version to go back to");
  set({ before: await useStore.getState().checkpoint("Before an AI update") });
}

const jobTitle = (job: Job) =>
  job.part ? `Reading “${job.part.title}”${job.part.left > 0 ? `, ${plural(Math.ceil(job.part.left / PART), "part")} left after this` : ""}` : "Reading your answers";

// Puts one reply into the world as a single undo step.
function take(reply: Record<string, unknown>[], job: Job | null, finished: boolean) {
  const { world: after, outcomes, asked } = applyChanges(world(), reply, {
    check: get().check, sourceTitle: job?.part?.title ?? (job ? "Your answers" : "AI chat"), answers: job?.answers,
  });
  useStore.getState().change(job && finished ? finishJob(after, job) : after);
  set((s) => ({ outcomes: [...s.outcomes, ...outcomes.filter((o) => o.state === "applied")] }));
  return { outcomes, asked };
}
const count = (outcomes: Outcome[], state: Outcome["state"]) => outcomes.filter((o) => o.state === state).length;
function summary(outcomes: Outcome[], asked: number) {
  const held = count(outcomes, "held");
  return [plural(count(outcomes, "applied"), "update") + " made", held && `${held} waiting for you`, asked && plural(asked, "question")].filter(Boolean).join(", ");
}

// ── Directly, with an API key or a model on this computer ──
let abort: AbortController | null = null;
export const stop = () => abort?.abort();

export async function read() {
  if (get().busy) return;
  const control = (abort = new AbortController());
  set({ busy: true });
  try {
    await begin();
    let limit = PART;
    for (let job = nextJob(world(), limit); job && !control.signal.aborted; job = nextJob(world(), limit)) {
      step(jobTitle(job));
      const title = jobTitle(job);
      const reply = await ask(GUIDE, describeJob(world(), job), control.signal, (all) => {
        const found = all.split("\n").filter((l) => l.includes('"op"')).length;
        if (found) restep(`${title}. ${plural(found, "thing")} found so far`);
      });
      if (control.signal.aborted) break;
      const { changes, done } = parseChanges(reply);
      if (!done && !changes.length) throw new Error("The AI’s reply was not in a form the app can use. Try again, or choose a more capable model.");
      const { outcomes, asked } = take(changes, job, done);
      restep(`${title.replace(/, .*left after this/, "")}: ${summary(outcomes, asked)}`);
      if (!done) { // the reply was cut short, so this part is read again in smaller pieces
        if (limit <= SMALLEST || !job.part) throw new Error("The AI kept stopping before it finished. What it did find is saved. Try a more capable model.");
        limit = Math.max(SMALLEST, Math.floor(Math.min(limit, job.part.body.length) / 2));
      }
    }
    if (control.signal.aborted) step("Stopped. What was already updated stays", "done");
    else step("Everything is read", "done");
  } catch (e) {
    if (control.signal.aborted) step("Stopped. What was already updated stays", "done");
    else fail((e as Error).message);
  } finally {
    if (abort === control) abort = null;
    set({ busy: false });
  }
}

// ── By copy and paste, with any AI chat ──
export async function prepareCopy() {
  try {
    await begin();
    set({ job: nextJob(world(), PART) });
    step("Waiting for the reply you paste back");
  } catch (e) { fail((e as Error).message); }
}
export const copyText = (job: Job) =>
  `${GUIDE}\n\nPut your whole answer in one code block, so it can be copied in one click.\n\n${describeJob(world(), job)}`;

export function pasteReply(reply: string): string | null {
  const job = get().job;
  const { changes, done } = parseChanges(reply);
  if (!job || (!changes.length && !done)) return "No updates were found in that. Copy the AI’s whole reply and paste it here.";
  const { outcomes, asked } = take(changes, job, done);
  step(`${job.part?.title ?? "Your answers"}: ${summary(outcomes, asked)}`, "done");
  if (!done) return "The reply was cut off before its end. What arrived is saved. Ask the AI to continue, then paste the rest.";
  set({ job: nextJob(world(), PART) });
  if (!get().job) step("Everything is read", "done");
  return null;
}

// ── Through an AI app such as Claude, which calls these tools ──
const handedOut = new Map<string, Job>();
let lastCallAt = 0;

async function tool({ tool: name, args }: ToolCall): Promise<string> {
  const fresh = Date.now() - lastCallAt > 10 * 60_000;
  lastCallAt = Date.now();
  switch (name) {
    case "look_at_world": {
      const w = world();
      const ids = Array.isArray(args.entries) ? args.entries.map(String) : [];
      if (fresh) set({ steps: [], outcomes: [], error: "", before: null });
      step("Looking over your world");
      const texts = storyTexts(w).filter((t) => !w.ai.skip.includes(t.id));
      const waiting = texts.map((t) => `- ${t.title}: ${plural(unread(w, t).length, "unread paragraph")}`).join("\n");
      return `${GUIDE}\n\nHERE you send changes with the update_world tool instead of writing them as lines.\n\nWORLD: ${useStore.getState().title}\n\n${describeWorld(w, ids.join("\n"), ids)}TEXTS\n${waiting || "The writer has not added any text yet."}`;
    }
    case "read_next_part": {
      const job = nextJob(world(), PART);
      if (!job) { step("Everything is read", "done"); return "Nothing new to read. Everything the writer ticked has been read."; }
      handedOut.set(job.token, job);
      step(jobTitle(job));
      return `part: ${job.token}\n\n${describeJob(world(), job)}`;
    }
    case "update_world": {
      const changes = Array.isArray(args.changes) ? args.changes.filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null) : [];
      const job = handedOut.get(String(args.part ?? "")) ?? null;
      if (get().before === null) {
        step("Saving a version to go back to");
        set({ before: await useStore.getState().checkpoint("Before an AI update") });
      }
      const { outcomes, asked } = take(changes, job, true);
      if (job) handedOut.delete(job.token);
      step(`${job?.part?.title ?? (job ? "Your answers" : "From your chat")}: ${summary(outcomes, asked)}`, "done");
      const lines = outcomes.filter((o) => o.state !== "applied").map((o) => `- ${o.state === "held" ? "Waiting for the writer’s yes in the app" : "Not done"}: ${o.title}. ${o.reason}`);
      const left = nextJob(world(), PART);
      return `${plural(count(outcomes, "applied"), "change")} made.${asked ? ` ${plural(asked, "question")} shown to the writer in the app.` : ""}\n${lines.join("\n")}\n${left ? "There is more to read: call read_next_part." : "Nothing is left to read. Tell the writer in a sentence or two what changed, and mention any questions waiting in the app."}`;
    }
    default: throw new Error(`There is no tool called ${name}.`);
  }
}

// Listens only while the author has chosen to connect an AI app.
let listening: AbortController | null = null;
export function listen() {
  const wanted = get().mode === "app" && useStore.getState().phase === "ready";
  if (!wanted) { listening?.abort(); listening = null; return; }
  if (listening) return;
  const control = (listening = new AbortController());
  void (async () => {
    while (!control.signal.aborted) {
      try {
        const call = await nextCall(control.signal);
        if (!call) continue;
        try { await answerCall(call.id, await tool(call)); }
        catch (e) { await answerCall(call.id, (e as Error).message, true); }
      } catch {
        if (!control.signal.aborted) await new Promise((r) => setTimeout(r, 3000)); // the program was closed
      }
    }
  })();
}
useAi.subscribe(listen);
useStore.subscribe((s, p) => {
  if (s.phase !== p.phase) listen();
  if (s.worldKey !== p.worldKey && p.phase === "ready" && !puttingBack) { // a different world was opened
    stop();
    handedOut.clear();
    set({ steps: [], outcomes: [], before: null, job: null, error: "" });
  }
});

// ── The author's side ──
export function answer(id: string, text: string) {
  const { ai, setAi } = useStore.getState();
  setAi({ questions: ai.questions.map((q) => (q.id === id ? { ...q, answer: text.trim() || undefined } : q)) });
}
export function dropQuestion(id: string) {
  const { ai, setAi } = useStore.getState();
  setAi({ questions: ai.questions.filter((q) => q.id !== id) });
}

type Held = World["ai"]["held"][number];
export function describeHeld(h: Held) {
  const change = h.change as Record<string, unknown>;
  return applyOne(world(), change, String(change.sourceTitle ?? ""));
}
export function settleHeld(ids: string[], accept: boolean) {
  let w = world();
  const outcomes: Outcome[] = [];
  const settled = new Set<string>();
  for (const h of w.ai.held.filter((x) => ids.includes(x.id))) {
    const change = h.change as Record<string, unknown>;
    if (!accept) { settled.add(h.id); continue; }
    const result = applyOne(w, change, String(change.sourceTitle ?? ""));
    if ("skip" in result) { // recorded meanwhile, or it still waits for another change
      if (result.skip === "Already recorded.") settled.add(h.id);
      continue;
    }
    settled.add(h.id);
    const { world: after, ...shown } = result;
    w = after;
    outcomes.push({ state: "applied", ...shown, quote: typeof change.quote === "string" ? change.quote : undefined });
  }
  w = { ...w, ai: { ...w.ai, held: w.ai.held.filter((h) => !settled.has(h.id)) } };
  useStore.getState().change(w);
  set((s) => ({ outcomes: [...s.outcomes, ...outcomes] }));
}

export function setSkip(textId: string, skip: boolean) {
  const { ai, setAi } = useStore.getState();
  setAi({ skip: skip ? [...new Set([...ai.skip, textId])] : ai.skip.filter((id) => id !== textId) });
}
export function readAgain(textId: string) {
  const { ai, setAi } = useStore.getState();
  setAi({ read: Object.fromEntries(Object.entries(ai.read).filter(([id]) => id !== textId)) });
}

// Back to the version saved before the run. The author's own writing and sources
// stay as they are now, and the present state is saved first, so this can be undone.
let puttingBack = false;
export async function putBack() {
  const { before } = get();
  if (!before) return;
  puttingBack = true;
  try {
    const { data } = readProject(await storage.loadSnapshot(before));
    const now = useStore.getState();
    const sources = Object.values(now.entities).filter((e) => e.type === "sourceDoc");
    await now.replaceWorld({
      ...data, entities: [...data.entities.filter((e) => e.type !== "sourceDoc"), ...sources],
      meta: { ...data.meta, writing: now.writing, mapImage: now.mapImage ?? undefined, title: now.title },
    }, "After an AI update that was put back");
    set({ outcomes: [], before: null, job: null, steps: [{ text: "Put back. The AI’s version is in Version History", state: "done" }], error: "" });
  } catch (e) {
    fail((e as Error).message);
  } finally { puttingBack = false; }
}

export { WRITING };
