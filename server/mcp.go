package main

import (
	"crypto/rand"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"slices"
	"time"
)

// AI apps such as Claude connect through the Model Context Protocol. This side
// only passes messages along: the open page does the work, so an AI app goes
// through exactly the same checks as every other way of using an AI. The page
// asks for calls only after the author has turned this on.

//go:embed tools.json
var toolsFile []byte

type toolCall struct {
	ID     string          `json:"id"`
	Tool   string          `json:"tool"`
	Args   json.RawMessage `json:"args"`
	result chan toolResult
}
type toolResult struct {
	Text    string `json:"text"`
	IsError bool   `json:"isError"`
}

const notConnected = "Worldbuilding Visualizer is not listening. Ask the writer to open their world in the browser, click the small robot at the right edge, and choose “Claude or another AI app”. If it is already open, clicking on its tab wakes it up."

var protocolVersions = []string{"2025-11-25", "2025-06-18", "2025-03-26"}

func (a *ai) mcp(w http.ResponseWriter, r *http.Request) {
	b, ok := readJSON(w, r)
	if !ok {
		return
	}
	var m struct {
		ID     json.RawMessage `json:"id"`
		Method string          `json:"method"`
		Params struct {
			ProtocolVersion string          `json:"protocolVersion"`
			Name            string          `json:"name"`
			Arguments       json.RawMessage `json:"arguments"`
		} `json:"params"`
	}
	if json.Unmarshal(b, &m) != nil {
		http.Error(w, "That is not a request this app understands.", http.StatusBadRequest)
		return
	}
	if len(m.ID) == 0 { // a notification needs no answer
		w.WriteHeader(http.StatusAccepted)
		return
	}
	var about struct {
		Instructions string          `json:"instructions"`
		Tools        json.RawMessage `json:"tools"`
	}
	if err := json.Unmarshal(toolsFile, &about); err != nil {
		fail(w, err)
		return
	}
	reply := map[string]any{"jsonrpc": "2.0", "id": m.ID}
	switch m.Method {
	case "initialize":
		version := protocolVersions[0]
		if slices.Contains(protocolVersions, m.Params.ProtocolVersion) {
			version = m.Params.ProtocolVersion
		}
		reply["result"] = map[string]any{
			"protocolVersion": version, "capabilities": map[string]any{"tools": map[string]any{}},
			"serverInfo":   map[string]any{"name": appID, "title": "Worldbuilding Visualizer", "version": appVersion},
			"instructions": about.Instructions,
		}
	case "ping":
		reply["result"] = map[string]any{}
	case "tools/list":
		reply["result"] = map[string]any{"tools": about.Tools}
	case "tools/call":
		res, connected := a.callPage(r, m.Params.Name, m.Params.Arguments)
		if !connected {
			w.Header().Set("X-Not-Connected", "1")
		}
		reply["result"] = map[string]any{"content": []map[string]string{{"type": "text", "text": res.Text}}, "isError": res.IsError}
	default:
		reply["error"] = map[string]any{"code": -32601, "message": "Not supported: " + m.Method}
	}
	sendJSON(w, reply)
}

func (a *ai) callPage(r *http.Request, tool string, args json.RawMessage) (toolResult, bool) {
	if len(args) == 0 || string(args) == "null" {
		args = json.RawMessage("{}")
	}
	id := make([]byte, 8)
	rand.Read(id)
	call := &toolCall{ID: hex.EncodeToString(id), Tool: tool, Args: args, result: make(chan toolResult, 1)}
	a.waitingMu.Lock()
	a.waiting[call.ID] = call
	a.waitingMu.Unlock()
	defer func() {
		a.waitingMu.Lock()
		delete(a.waiting, call.ID)
		a.waitingMu.Unlock()
	}()

	select {
	case a.calls <- call:
	case <-time.After(a.takeCall):
		return toolResult{notConnected, true}, false
	case <-r.Context().Done():
		return toolResult{"Cancelled.", true}, true
	}
	select {
	case res := <-call.result:
		return res, true
	case <-time.After(a.finish):
		return toolResult{"The app did not answer in time. Look at the world again before repeating a change.", true}, true
	case <-r.Context().Done():
		return toolResult{"Cancelled.", true}, true
	}
}

// nextCall holds the page's request open until an AI app wants something. It is
// a POST so that another website cannot trigger it.
func (a *ai) nextCall(w http.ResponseWriter, r *http.Request) {
	select {
	case call := <-a.calls:
		sendJSON(w, call)
	case <-time.After(25 * time.Second):
		w.WriteHeader(http.StatusNoContent)
	case <-r.Context().Done():
	}
}

func (a *ai) answerCall(w http.ResponseWriter, r *http.Request) {
	b, ok := readJSON(w, r)
	if !ok {
		return
	}
	var res toolResult
	if json.Unmarshal(b, &res) != nil {
		http.Error(w, "That is not an answer.", http.StatusBadRequest)
		return
	}
	a.waitingMu.Lock()
	call := a.waiting[r.PathValue("id")]
	delete(a.waiting, r.PathValue("id"))
	a.waitingMu.Unlock()
	if call != nil {
		call.result <- res
	}
	w.WriteHeader(http.StatusNoContent)
}
