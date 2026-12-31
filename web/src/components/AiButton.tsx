import { useAi } from "../ai/run";
import { useStore } from "../store/store";

export function Robot() {
  return (
    <svg className="robot" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 6.5V4" /><circle cx="12" cy="3" r="1" />
      <rect x="4.5" y="6.5" width="15" height="12" rx="3.5" />
      <path d="M2.5 11v3M21.5 11v3M9.5 15.5h5" />
      <g className="eyes" fill="currentColor" stroke="none"><circle cx="9" cy="11.5" r="1.3" /><circle cx="15" cy="11.5" r="1.3" /></g>
    </svg>
  );
}

// The small tab at the right edge. Quiet while you work: it names itself when you
// point at it, and only shows a mark when something is waiting for you.
export function AiButton() {
  const { hidden, open, busy, mode } = useAi();
  const waiting = useStore((s) => s.ai.questions.filter((q) => !q.answer).length + s.ai.held.length);
  if (hidden || open) return null;
  const marks = mode === "off" ? 0 : waiting;
  const label = busy ? "AI is reading" : marks ? `AI helper: ${marks} waiting for you` : "AI helper";
  return (
    <button className={"ai-tab" + (busy ? " busy" : "")} aria-label={label} onClick={() => useAi.setState({ open: true })}>
      <span className="ai-tab-icon"><Robot />{marks > 0 && <span className="ai-count">{marks > 9 ? "9+" : marks}</span>}</span>
      <span className="ai-tab-label">{busy ? "Reading…" : "AI helper"}</span>
    </button>
  );
}
