import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useStore } from "../store/store";
import {
  answer, copyText, describeHeld, dropQuestion, pasteReply, prepareCopy, putBack, read, readAgain,
  setCheck, setHidden, setMode, setSkip, settleHeld, stop, useAi,
} from "../ai/run";
import { storyTexts, unread } from "../ai/texts";
import { tabLabel, type Edit, type Outcome } from "../ai/changes";
import { forgetSettings, listModels, loadSettings, saveSettings, type AiSettings } from "../ai/server";
import type { AiQuestion } from "../data/types";
import { storage } from "../storage";
import { Robot } from "./AiButton";

// The AI screen. It takes the place of the details panel, so the tabs stay in
// view while they fill in.
export function AiPanel({ onTab, onOpen }: { onTab: (id: string) => void; onOpen: (entityId: string) => void }) {
  const mode = useAi((s) => s.mode);
  const [setup, setSetup] = useState(false);
  return (
    <aside className="inspector ai-panel" aria-label="AI helper">
      <div className="insp-head">
        <span className="ai-title"><Robot /> AI helper</span>
        <button className="btn" onClick={() => useAi.setState({ open: false })} aria-label="Close AI helper">✕</button>
      </div>
      <div className="insp-body">
        {mode === "off" || setup ? <Setup onDone={() => setSetup(false)} /> : <Work onTab={onTab} onOpen={onOpen} onSetup={() => setSetup(true)} />}
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="insp-section"><h4>{title}</h4>{children}</section>;
}

// ── Choosing a connection ──

function Setup({ onDone }: { onDone: () => void }) {
  const mode = useAi((s) => s.mode);
  const [chosen, setChosen] = useState(mode);
  const local = storage.kind === "file";
  const use = (m: typeof mode) => { setMode(m); onDone(); };
  const option = (id: typeof mode, title: string, text: string, body: ReactNode, off = false) => (
    <div className="ai-choice" key={id}>
      <label className={off ? "faint" : undefined}>
        <input type="radio" name="ai-mode" checked={chosen === id} disabled={off} onChange={() => setChosen(id)} />
        <span><b>{title}</b><small>{text}</small></span>
      </label>
      {chosen === id && !off && <div className="ai-choice-body">{body}</div>}
    </div>
  );
  const needsProgram = " Needs the downloaded program, not the single HTML file.";
  return (
    <>
      <p className="ai-promise">
        {mode === "off" && <><b>AI is off, and you never need it.</b> </>}
        If you turn it on, it reads what you have written and files it into the tabs. It does not write for you: it has no way to change your Writing tab or your sources, and it is told to record only what you wrote.
      </p>
      {option("app", "Claude or another AI app", "Uses the account you already have. No key needed." + (local ? "" : needsProgram), <ConnectApp onUse={() => use("app")} />, !local)}
      {option("copy", "Any AI chat, by copy and paste", "Works with free accounts. Nothing to install.", (
        <>
          <p>The app writes the request, you paste it into any AI chat, then paste the reply back here.</p>
          <button className="btn primary" onClick={() => use("copy")}>Use copy and paste</button>
        </>
      ))}
      {option("key", "API key, or an AI on this computer", "Everything happens in this panel. A key is billed by its provider for each use; an AI on your own computer is free." + (local ? "" : needsProgram), <ConnectKey onUse={() => use("key")} />, !local)}
      <p className="faint small">
        Your sources and writing go to the AI you choose, under that company’s terms, so check its training setting first. The{" "}
        <a href="https://github.com/AaravB2121/worldbuilding-visualizer#ai-is-optional" target="_blank" rel="noreferrer">project page</a> shows where to find it.
      </p>
      <div className="ws-actions">
        {mode !== "off" && <button className="btn" onClick={onDone}>Back</button>}
        {mode !== "off" && <button className="btn" onClick={() => use("off")}>Turn AI off</button>}
        <button className="btn" onClick={() => setHidden(true)}>Hide the robot</button>
      </div>
    </>
  );
}

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); }
    catch { // pages opened straight from disk may not use the clipboard
      const area = Object.assign(document.createElement("textarea"), { value: text });
      document.body.append(area);
      area.select();
      const worked = document.execCommand("copy");
      area.remove();
      if (!worked) { setState("Could not copy"); return; }
    }
    setState("Copied");
    setTimeout(() => setState(""), 2000);
  };
  return <button className="btn" onClick={copy}>{state || label}</button>;
}

function ConnectApp({ onUse }: { onUse: () => void }) {
  const address = `${location.origin}/mcp`;
  return (
    <>
      <p><b>Claude on Windows or Mac</b></p>
      <ol>
        <li><a href="/claude-extension" download="worldbuilding-visualizer.mcpb">Get the Claude extension</a> and double-click it. Claude opens and asks you to install it.</li>
        <li>Click <b>Turn on</b> below, and keep this app open.</li>
        <li>In Claude, say: <i>Read my new writing and update my world.</i></li>
      </ol>
      <details>
        <summary>Claude Code or another AI app</summary>
        <p>Any app that accepts a local MCP server over HTTP can connect to this address:</p>
        <code>{address}</code>
        <p>For Claude Code, run:</p>
        <code>claude mcp add --transport http worldbuilding {address}</code>
        <p className="faint small">AI chats on a website cannot reach your computer. Use copy and paste for those.</p>
      </details>
      <button className="btn primary" onClick={onUse}>Turn on</button>
    </>
  );
}

const SERVICES = [
  { id: "anthropic", label: "Claude (Anthropic)", base: "", keys: "https://platform.claude.com/settings/keys", model: "claude-opus-5-6" },
  { id: "openai", label: "ChatGPT models (OpenAI)", base: "https://api.openai.com/v1", keys: "https://platform.openai.com/api-keys" },
  { id: "gemini", label: "Gemini (Google)", base: "https://generativelanguage.googleapis.com/v1beta/openai", keys: "https://aistudio.google.com/apikey" },
  { id: "ollama", label: "On this computer: Ollama", base: "http://localhost:11434/v1" },
  { id: "lmstudio", label: "On this computer: LM Studio", base: "http://localhost:1234/v1" },
  { id: "other", label: "Another service", base: "" },
];
const problem = (e: unknown) => (e as Error).message;

function ConnectKey({ onUse }: { onUse: () => void }) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [service, setService] = useState(SERVICES[0]);
  const [base, setBase] = useState("");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<string[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      if (!s.provider) return;
      setService(SERVICES.find((x) => x.id === s.provider) ?? SERVICES[0]);
      setBase(s.base);
      setModel(s.model);
    }).catch((e) => setMessage(problem(e)));
  }, []);

  const pick = (id: string) => {
    const next = SERVICES.find((x) => x.id === id)!;
    setService(next); setBase(next.base); setKey(""); setModel(""); setModels(null); setMessage("");
  };
  const onComputer = service.id === "ollama" || service.id === "lmstudio";
  const hasKey = !!settings?.hasKey && settings.provider === service.id && settings.base === base;
  const save = (chosen: string) => saveSettings({ provider: service.id, base, model: chosen, key: key || undefined });

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true); setMessage("");
    try { await action(); } catch (e) { setMessage(problem(e)); }
    setBusy(false);
  };
  const check = () => attempt(async () => {
    setSettings(await save(model));
    setKey("");
    const list = await listModels();
    setModels(list);
    if (!list.length) setMessage("It answered, but offers no models yet.");
    else if (!list.includes(model)) setModel(service.model && list.includes(service.model) ? service.model : list[0]);
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); void (model && (models || hasKey) ? attempt(async () => { await save(model); onUse(); }) : check()); }}>
      <label className="field"><span>Service</span>
        <select value={service.id} onChange={(e) => pick(e.target.value)}>{SERVICES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
      </label>
      {service.id !== "anthropic" && (service.id === "other" || onComputer) && (
        <label className="field"><span>Address</span><input value={base} placeholder="https://…/v1" onChange={(e) => { setBase(e.target.value); setModels(null); }} /></label>
      )}
      {!onComputer && (
        <label className="field"><span>API key</span>
          <input type="password" autoComplete="off" value={key} placeholder={hasKey ? "Saved. Type to replace it" : "Paste your key"} onChange={(e) => { setKey(e.target.value); setModels(null); }} />
        </label>
      )}
      {service.keys && <p className="faint small"><a href={service.keys} target="_blank" rel="noreferrer">Get a key</a>. It is billed separately from a chat subscription, and is kept in your user settings on this computer, never in your world.</p>}
      {service.id === "ollama" && <p className="faint small">On most computers Ollama starts with a context length of 4k, which is too small. Raise it to 32k or more in Ollama’s settings, or parts of your text will be missed.</p>}
      {(models?.length || (hasKey && model)) ? (
        <label className="field"><span>Model</span>
          {models?.length ? <select value={model} onChange={(e) => setModel(e.target.value)}>{models.map((m) => <option key={m}>{m}</option>)}</select>
            : <input value={model} onChange={(e) => setModel(e.target.value)} />}
        </label>
      ) : null}
      {message && <p className="ai-error" role="alert">{message}</p>}
      <div className="ws-actions">
        <button className="btn primary" disabled={busy || (service.id !== "anthropic" && !base)}>{busy ? "Checking…" : model && (models || hasKey) ? "Use this" : "Connect"}</button>
        {hasKey && <button type="button" className="btn" onClick={() => attempt(async () => { await forgetSettings(); setSettings(null); setKey(""); setModels(null); setModel(""); if (useAi.getState().mode === "key") setMode("off"); })}>Forget this key</button>}
      </div>
    </form>
  );
}

// ── Reading, questions and updates ──

const HOW = { off: "", app: "Through an AI app", copy: "By copy and paste", key: "With a key, or an AI on this computer" };

function Work({ onTab, onOpen, onSetup }: { onTab: (id: string) => void; onOpen: (id: string) => void; onSetup: () => void }) {
  const { mode, check, busy, steps, outcomes, error, before, job } = useAi();
  const questions = useStore((s) => s.ai.questions);
  const held = useStore((s) => s.ai.held);
  const answered = questions.filter((q) => q.answer);
  const started = steps.length > 0;

  return (
    <>
      <div className="ai-how small"><span>{HOW[mode]}</span><button className="plain linkish" disabled={busy} onClick={onSetup}>Change</button></div>

      <Texts onTab={onTab} />

      {mode === "key" && (busy
        ? <button className="btn" onClick={stop}>Stop</button>
        : <Go label={answered.length ? "Send answers and read" : "Read and update the tabs"} onClick={read} answers={answered.length} />)}
      {mode === "copy" && !job && <Go label={answered.length ? "Prepare the next request" : "Prepare the request"} onClick={prepareCopy} answers={answered.length} />}
      {mode === "copy" && job && <Paste key={job.token} text={copyText(job)} />}
      {mode === "app" && (
        <div className="panel small">
          In Claude, or the AI app you connected, say <i>“{answered.length ? "I answered your questions, continue" : "Read my new writing and update my world"}.”</i> Progress shows up here.
        </div>
      )}

      <label className="check"><input type="checkbox" checked={check} disabled={busy} onChange={(e) => setCheck(e.target.checked)} />Ask me before every change</label>

      {(started || error) && (
        <Section title="Progress">
          <ul className="ai-steps" aria-live="polite">{steps.slice(-8).map((s, i) => <li key={i} className={s.state}>{s.text}</li>)}</ul>
          {error && <p className="ai-error" role="alert">{error}</p>}
        </Section>
      )}

      {questions.length > 0 && (
        <Section title={`Questions for you (${questions.length - answered.length})`}>
          {questions.map((q) => <Question key={q.id} q={q} />)}
        </Section>
      )}

      {held.length > 0 && (
        <Section title={`Waiting for your yes (${held.length})`}>
          {held.map((h) => {
            const shown = describeHeld(h);
            const quote = (h.change as { quote?: unknown }).quote;
            return (
              <div className="ai-item" key={h.id}>
                <b>{shown.title}</b>
                {"edits" in shown ? <Edits edits={shown.edits} /> : <p className="faint small">{shown.skip}</p>}
                {typeof quote === "string" && <blockquote>{quote}</blockquote>}
                {h.reason && <p className="faint small">{h.reason}</p>}
                <div className="ws-actions">
                  <button className="btn" onClick={() => settleHeld([h.id], true)}>Make this change</button>
                  <button className="btn" onClick={() => settleHeld([h.id], false)}>Leave it out</button>
                </div>
              </div>
            );
          })}
          {held.length > 1 && (
            <div className="ws-actions">
              <button className="btn" onClick={() => settleHeld(held.map((h) => h.id), true)}>Make all of these</button>
              <button className="btn" onClick={() => settleHeld(held.map((h) => h.id), false)}>Leave all out</button>
            </div>
          )}
        </Section>
      )}

      {outcomes.length > 0 && (
        <Section title={`Updated (${outcomes.length})`}>
          <Updated outcomes={outcomes} onTab={onTab} onOpen={onOpen} />
          {before && !busy && (
            <button className="btn danger" onClick={() => { if (confirm("Put the tabs back to how they were before this update?\n\nYour writing and sources stay as they are now. The current state is saved to Version History first.")) void putBack(); }}>
              Put everything back
            </button>
          )}
        </Section>
      )}
    </>
  );
}

function Go({ label, onClick, answers }: { label: string; onClick: () => void; answers: number }) {
  const s = useStore();
  const waiting = useMemo(() => storyTexts(s).some((t) => !s.ai.skip.includes(t.id) && unread(s, t).length), [s.entities, s.writing, s.ai]);
  return <button className="btn primary ai-go" disabled={!waiting && !answers} onClick={onClick}>{waiting || answers ? label : "Nothing new to read"}</button>;
}

function Texts({ onTab }: { onTab: (id: string) => void }) {
  const s = useStore();
  const busy = useAi((x) => x.busy);
  const texts = useMemo(() => storyTexts(s).map((t) => ({ ...t, left: unread(s, t).length })), [s.entities, s.writing, s.ai]);
  return (
    <div>
      {texts.length === 0 && <p className="muted small">There is nothing to read yet. Write in the Writing tab, or add files you already have.</p>}
      {texts.map((t) => (
        <div className="ai-text" key={t.id}>
          <label className="check"><input type="checkbox" disabled={busy} checked={!s.ai.skip.includes(t.id)} onChange={(e) => setSkip(t.id, !e.target.checked)} />{t.title}</label>
          <span className="faint small">{t.left === 0 ? "read" : t.left === t.paragraphs.length ? "new" : "has changes"}</span>
          {t.left < t.paragraphs.length && !busy && <button className="plain small" onClick={() => readAgain(t.id)} title="Mark as unread">again</button>}
        </div>
      ))}
      <div className="ws-actions" style={{ marginTop: 8 }}>
        <button className="btn" onClick={() => onTab("sources")}>Add sources</button>
        <button className="btn" onClick={() => onTab("writing")}>Describe a change</button>
      </div>
    </div>
  );
}

function Paste({ text }: { text: string }) {
  const [reply, setReply] = useState("");
  const [message, setMessage] = useState("");
  return (
    <div className="panel small ai-paste">
      <div><b>1.</b> <Copy text={text} label="Copy the request" /> and paste it into your AI chat.</div>
      <div><b>2.</b> Copy its whole reply and paste it here:</div>
      <textarea aria-label="The AI’s reply" value={reply} onChange={(e) => setReply(e.target.value)} />
      {message && <p className="ai-error" role="alert">{message}</p>}
      <div className="ws-actions">
        <button className="btn primary" disabled={!reply.trim()} onClick={() => { const problem = pasteReply(reply); setMessage(problem ?? ""); if (!problem || problem.startsWith("The reply was cut")) setReply(""); }}>Update the tabs</button>
        <button className="btn" onClick={() => useAi.setState({ job: null, steps: [] })}>Cancel</button>
      </div>
    </div>
  );
}

function Question({ q }: { q: AiQuestion }) {
  const [draft, setDraft] = useState("");
  if (q.answer) {
    return (
      <div className="ai-item">
        <p>{q.text}</p>
        <p className="small"><b>You said:</b> {q.answer} <button className="plain linkish" onClick={() => { setDraft(q.answer!); answer(q.id, ""); }}>Change</button></p>
      </div>
    );
  }
  return (
    <div className="ai-item">
      <p><b>{q.text}</b></p>
      {q.quote && <blockquote>{q.quote}</blockquote>}
      {q.options.length > 0 && <div className="ws-actions">{q.options.map((o) => <button key={o} className="btn wrap" onClick={() => answer(q.id, o)}>{o}</button>)}</div>}
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) answer(q.id, draft); }}>
        <input aria-label="Your answer" value={draft} placeholder="Or in your own words" onChange={(e) => setDraft(e.target.value)} />
        <button className="btn" disabled={!draft.trim()}>Answer</button>
      </form>
      <button className="plain small" onClick={() => dropQuestion(q.id)}>Skip this question</button>
    </div>
  );
}

function Edits({ edits }: { edits: Edit[] }) {
  return (
    <ul className="ai-edits">
      {edits.map((e, i) => (
        <li key={i}><span className="faint">{e.label}:</span> {e.before && <del>{e.before}</del>} {e.after && <span>{e.after}</span>}</li>
      ))}
    </ul>
  );
}

function Updated({ outcomes, onTab, onOpen }: { outcomes: Outcome[]; onTab: (id: string) => void; onOpen: (id: string) => void }) {
  const byTab = new Map<string, Outcome[]>();
  for (const o of outcomes) byTab.set(o.tab ?? "", [...(byTab.get(o.tab ?? "") ?? []), o]);
  return (
    <>
      {[...byTab].map(([tab, list]) => (
        <details key={tab} open={byTab.size < 4}>
          <summary><b>{tabLabel(tab)}</b> <span className="faint">{list.length}</span></summary>
          <button className="plain linkish small" onClick={() => onTab(tab)}>Go to {tabLabel(tab)}</button>
          {list.map((o, i) => (
            <details key={i} className="ai-item">
              <summary>{o.title}</summary>
              <Edits edits={o.edits} />
              {o.quote && <blockquote>{o.quote}</blockquote>}
              {o.entityId && <button className="plain linkish small" onClick={() => onOpen(o.entityId!)}>Open to edit</button>}
            </details>
          ))}
        </details>
      ))}
    </>
  );
}
