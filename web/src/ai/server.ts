// Calls to the local program, which holds the API key and talks to the AI.
export interface AiSettings { provider: string; base: string; model: string; hasKey: boolean }

async function call(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(path, { cache: "no-store", ...init });
  if (!res.ok) throw new Error((await res.text()).trim() || `Error ${res.status}`);
  return res;
}
const json = (method: string, body: unknown, signal?: AbortSignal): RequestInit =>
  ({ method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" }, signal });

export const loadSettings = async (): Promise<AiSettings> => (await call("/api/ai/settings")).json();
export const saveSettings = async (s: { provider: string; base: string; model: string; key?: string }): Promise<AiSettings> =>
  (await call("/api/ai/settings", json("PUT", s))).json();
export const forgetSettings = () => call("/api/ai/settings", { method: "DELETE" });
export const listModels = async (): Promise<string[]> => (await call("/api/ai/models")).json();

// Sends one request and reports the reply as it grows.
export async function ask(system: string, prompt: string, signal: AbortSignal, onText: (all: string) => void): Promise<string> {
  const res = await call("/api/ai/ask", json("POST", { system, prompt }, signal));
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = "", all = "", ended = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (waiting + value).split("\n");
    waiting = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const m = JSON.parse(line) as { text?: string; error?: string; end?: boolean };
      if (m.error) throw new Error(m.error);
      if (m.end) ended = true;
      if (m.text) onText((all += m.text));
    }
  }
  if (!ended) throw new Error("The connection was lost before the reply finished.");
  return all;
}

export interface ToolCall { id: string; tool: string; args: Record<string, unknown> }
// Waits for the next request from a connected AI app. Null: nothing yet, ask again.
export async function nextCall(signal: AbortSignal): Promise<ToolCall | null> {
  const res = await call("/api/ai/calls", { method: "POST", signal });
  return res.status === 204 ? null : res.json();
}
export const answerCall = (id: string, text: string, isError = false) => call(`/api/ai/calls/${id}`, json("POST", { text, isError }));
