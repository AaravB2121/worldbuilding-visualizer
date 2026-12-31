// Connects the Claude desktop app to Worldbuilding Visualizer on this computer.
// It passes requests to the app's own address and never contacts anything else.
"use strict";
const http = require("node:http");
const readline = require("node:readline");
const { instructions, tools } = require("./tools.json");
const { version } = require("../manifest.json");

const FIRST_PORT = 4747, PORTS = 20;
const NOT_OPEN = "Worldbuilding Visualizer is not open. Ask the writer to start it on this computer, then click the small robot at the right edge and choose “Claude or another AI app”.";

function request(port, method, path, body, timeout) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path, timeout, headers: body ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } : {} }, (res) => {
      const parts = [];
      res.on("data", (d) => parts.push(d));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts).toString("utf8") }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end(body);
  });
}

// Several worlds can be open at once; the one that turned this on answers.
async function call(message) {
  const ports = Array.from({ length: PORTS }, (_, i) => FIRST_PORT + i);
  const found = await Promise.all(ports.map((port) =>
    request(port, "GET", "/api/ping", null, 1500).then((r) => r.headers["x-app"] === "worldbuilding-visualizer", () => false)));
  const answers = await Promise.all(ports.filter((_, i) => found[i]).map((port) =>
    request(port, "POST", "/mcp", JSON.stringify(message), 90000).catch(() => null)));
  const good = answers.filter((a) => a && a.status === 200);
  const best = good.find((a) => !a.headers["x-not-connected"]) ?? good[0];
  return best ? JSON.parse(best.body) : { jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: NOT_OPEN }], isError: true } };
}

async function answer(message) {
  const ok = (result) => ({ jsonrpc: "2.0", id: message.id, result });
  switch (message.method) {
    case "initialize":
      return ok({
        protocolVersion: message.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} },
        serverInfo: { name: "worldbuilding-visualizer", title: "Worldbuilding Visualizer", version }, instructions,
      });
    case "ping": return ok({});
    case "tools/list": return ok({ tools });
    case "tools/call": return call(message);
    default: return { jsonrpc: "2.0", id: message.id, error: { code: -32601, message: `Not supported: ${message.method}` } };
  }
}

readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (message.id === undefined || !message.method) return;
  const reply = await answer(message).catch((e) => ({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: e.message } }));
  process.stdout.write(JSON.stringify(reply) + "\n");
});
