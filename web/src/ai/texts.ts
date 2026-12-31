// The author's own words, cut into parts an AI can read one at a time. Only
// paragraphs that were not read before are handed out, so adding one note to a
// long draft never means reading (or paying for) the whole draft again.
import type { AiQuestion } from "../data/types";
import type { World } from "../store/store";

export interface StoryText { id: string; title: string; paragraphs: string[] }

export const WRITING = "writing";
const LONG_PARAGRAPH = 4000;

// The Writing tab only ever holds the simple tags that sanitizeHtml allows.
export function htmlToText(html: string): string {
  return html
    .replace(/<(?:br|hr|\/?(?:p|div|ul|ol|li|h[1-4]|blockquote))\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

function paragraphs(text: string): string[] {
  return text.split(/\n+/).map((p) => p.trim()).filter(Boolean).flatMap((p) => {
    const pieces: string[] = [];
    let rest = p;
    while (rest.length > LONG_PARAGRAPH) { // no line breaks at all: cut after a sentence
      const window = rest.slice(0, LONG_PARAGRAPH);
      const at = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "));
      const cut = at > 500 ? at + 1 : Math.max(window.lastIndexOf(" "), 0) || LONG_PARAGRAPH;
      pieces.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    return [...pieces, rest];
  });
}

export function storyTexts(world: World): StoryText[] {
  const sources = Object.values(world.entities)
    .filter((e) => e.type === "sourceDoc" && e.sourceText?.trim() && e.status !== "archived")
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((e) => ({ id: e.id, title: e.name, paragraphs: paragraphs(e.sourceText!) }));
  const writing = paragraphs(htmlToText(world.writing));
  return writing.length ? [...sources, { id: WRITING, title: "Writing tab", paragraphs: writing }] : sources;
}

// FNV-1a: short, stable, and only used to notice that a paragraph changed.
export function fingerprint(paragraph: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < paragraph.length; i++) h = Math.imul(h ^ paragraph.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export function unread(world: World, text: StoryText): string[] {
  const seen = new Set(world.ai.read[text.id]);
  return text.paragraphs.filter((p) => !seen.has(fingerprint(p)));
}

// One round of work for the AI: answers the author has given, then new text.
export interface Job {
  token: string;
  answers: AiQuestion[];
  part?: { textId: string; title: string; before: string; body: string; marks: string[]; left: number };
}

export function nextJob(world: World, limit: number): Job | null {
  const answers = world.ai.questions.filter((q) => q.answer);
  let part: Job["part"];
  for (const text of storyTexts(world)) {
    if (world.ai.skip.includes(text.id)) continue;
    const seen = new Set(world.ai.read[text.id]);
    const start = text.paragraphs.findIndex((p) => !seen.has(fingerprint(p)));
    if (start < 0) continue;
    const body: string[] = [];
    let size = 0;
    for (const p of text.paragraphs.slice(start)) {
      if (seen.has(fingerprint(p))) continue;
      if (body.length && size + p.length > limit) break;
      body.push(p);
      size += p.length;
    }
    const total = unread(world, text).reduce((n, p) => n + p.length, 0);
    part = {
      textId: text.id, title: text.title, body: body.join("\n\n"), marks: body.map(fingerprint), left: total - size,
      before: text.paragraphs.slice(Math.max(0, start - 3), start).join("\n\n").slice(-800),
    };
    break;
  }
  if (!part && !answers.length) return null;
  const token = fingerprint([part?.textId, ...(part?.marks ?? []), ...answers.map((q) => q.id + q.answer)].join(" "));
  return { token, answers, part };
}

export function finishJob(world: World, job: Job): World {
  const { read, questions } = world.ai;
  const done = new Set(job.answers.map((q) => q.id));
  const part = job.part;
  return {
    ...world,
    ai: {
      ...world.ai,
      questions: questions.filter((q) => !done.has(q.id)),
      read: part ? { ...read, [part.textId]: [...new Set([...(read[part.textId] ?? []), ...part.marks])] } : read,
    },
  };
}

const plain = (s: string) =>
  s.toLowerCase().normalize("NFKC").replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[*_\s]+/g, " ").trim();

// Everything the author wrote, ready to look quotes up in.
export function evidence(world: World, answers: AiQuestion[] = []): string {
  return plain([...storyTexts(world).flatMap((t) => t.paragraphs), ...answers.map((q) => q.answer ?? "")].join(" "));
}

// True only when every piece of the quote really is in the author's text.
export function isQuoted(quote: string | undefined, written: string): boolean {
  const pieces = plain(quote ?? "").split(/\s*(?:\.\.\.|…|\[\.\.\.\])\s*/).map((p) => p.replace(/^["']+|["']+$/g, "")).filter(Boolean);
  return pieces.length > 0 && pieces.every((p) => p.length >= 3 && written.includes(p));
}
