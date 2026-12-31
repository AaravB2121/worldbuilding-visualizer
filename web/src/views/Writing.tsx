import { useEffect, useRef } from "react";
import { useStore } from "../store/store";
import { sanitizeHtml, textToHtml } from "../lib/sanitize";

// A plain page for prose and loose notes.
export function Writing() {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const setWriting = useStore((s) => s.setWriting);

  const stored = useStore((s) => s.writing);
  const own = useRef(""); // the text as this editor last knew it

  // The browser owns the text while you type; the store gets a copy.
  const keep = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (ref.current) setWriting((own.current = ref.current.innerHTML));
  };
  const onInput = () => { clearTimeout(timer.current); timer.current = window.setTimeout(keep, 300); };

  useEffect(() => {
    const editor = ref.current!;
    editor.innerHTML = own.current = useStore.getState().writing;
    return () => { // keep the last words when switching tabs
      if (timer.current === undefined) return;
      clearTimeout(timer.current);
      timer.current = undefined;
      setWriting(editor.innerHTML);
    };
  }, [setWriting]);

  useEffect(() => { // undo or redo changed the text from outside
    if (stored !== own.current) ref.current!.innerHTML = own.current = stored;
  }, [stored]);

  // execCommand is old but still the simplest way to format a selection and keep undo working.
  const exec = (command: string, value?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, value);
    onInput();
  };
  const button = (label: string, title: string, command: string, value?: string) => (
    <button className="btn" title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(command, value)}>{label}</button>
  );

  const addFile = async (f: File) => {
    ref.current!.insertAdjacentHTML("beforeend", textToHtml(await f.text()));
    keep();
  };

  return (
    <div className="writing">
      <div className="toolbar">
        {button("B", "Bold", "bold")}
        {button("I", "Italic", "italic")}
        {button("Heading", "Heading", "formatBlock", "H3")}
        {button("Body", "Body text", "formatBlock", "DIV")}
        {button("List", "Bulleted list", "insertUnorderedList")}
        <button className="btn" style={{ marginLeft: "auto" }} onClick={() => fileRef.current?.click()}>Add a text file</button>
        <input ref={fileRef} type="file" accept=".txt,.md,text/plain,text/markdown" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void addFile(f); e.target.value = ""; }} />
      </div>
      <div
        ref={ref}
        className="writing-editor"
        role="textbox"
        aria-multiline="true"
        aria-label="Writing"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        onInput={onInput}
        onBlur={() => { if (timer.current !== undefined) keep(); }}
        onPaste={(e) => {
          const html = e.clipboardData.getData("text/html");
          if (!html) return;
          e.preventDefault();
          exec("insertHTML", sanitizeHtml(html));
        }}
      />
    </div>
  );
}
