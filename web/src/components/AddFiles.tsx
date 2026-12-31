import { useRef, useState } from "react";
import { useStore } from "../store/store";
import { TEXT_FILES, readTextFile } from "../lib/readFile";
import { fingerprint } from "../ai/texts";
import type { Entity } from "../data/types";

// Adds files the author already has as sources, text included.
export function AddFiles() {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  const add = async (files: File[]) => {
    const problems: string[] = [];
    const now = Date.now();
    const added: Entity[] = [];
    for (const file of files) {
      try {
        const sourceText = await readTextFile(file);
        added.push({
          id: `source-${fingerprint(file.name + sourceText)}-${(now + added.length).toString(36)}`, type: "sourceDoc", status: "canon", sourceText,
          name: file.name.replace(/\.[^.]+$/, ""), shortSummary: `${sourceText.split(/\s+/).length.toLocaleString()} words, from ${file.name}`,
          createdAt: now + added.length, updatedAt: now,
        });
      } catch (e) { problems.push(`${file.name}: ${(e as Error).message}`); }
    }
    const { entities, change } = useStore.getState();
    if (added.length) change({ entities: { ...entities, ...Object.fromEntries(added.map((e) => [e.id, e])) } });
    setMessage(problems.join(" "));
  };

  return (
    <>
      <button className="btn" onClick={() => input.current?.click()} title="Word, OpenDocument, .txt or .md">Add files</button>
      <input ref={input} type="file" multiple accept={TEXT_FILES} hidden aria-label="Add files"
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void add(files); }} />
      {message && <span className="ai-error" role="alert">{message}</span>}
    </>
  );
}
