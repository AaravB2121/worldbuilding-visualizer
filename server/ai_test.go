package main

import (
	"bufio"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func startAI(t *testing.T) (*ai, *httptest.Server) {
	t.Helper()
	a := newAI(filepath.Join(t.TempDir(), "settings", "ai.json"))
	a.takeCall = 300 * time.Millisecond
	srv := httptest.NewServer(newHandler(&store{dir: t.TempDir()}, a))
	t.Cleanup(srv.Close)
	return a, srv
}

func contains(t *testing.T, got string, parts ...string) {
	t.Helper()
	for _, p := range parts {
		if !strings.Contains(got, p) {
			t.Fatalf("%q is missing from %s", p, got)
		}
	}
}

func TestTheKeyStaysPrivateAndWithItsAddress(t *testing.T) {
	a, srv := startAI(t)
	api := srv.URL + "/api/ai/settings"
	_, body := send(t, "PUT", api, `{"provider":"openai","base":"https://one.example/v1/","model":"m","key":"sk-secret"}`)
	contains(t, body, `"hasKey":true`, `"base":"https://one.example/v1"`)
	_, body = send(t, "GET", api, "")
	if strings.Contains(body, "sk-secret") {
		t.Fatal("the key was sent to the page")
	}
	send(t, "PUT", api, `{"provider":"openai","base":"https://one.example/v1","model":"m2"}`)
	if s, _ := a.load(); s.Key != "sk-secret" || s.Model != "m2" {
		t.Fatalf("the key was not kept: %+v", s)
	}
	_, body = send(t, "PUT", api, `{"provider":"openai","base":"https://two.example/v1","model":"m"}`)
	contains(t, body, `"hasKey":false`)
	if info, err := os.Stat(a.file); err != nil || info.Mode().Perm()&0o077 != 0 {
		t.Fatalf("others can read the settings: %v %v", info.Mode(), err)
	}
	for _, bad := range []string{"http://one.example/v1", "file:///etc", "nonsense", ""} {
		res, _ := send(t, "PUT", api, `{"provider":"other","base":"`+bad+`"}`)
		want(t, res, 400)
	}
	res, _ := send(t, "DELETE", api, "")
	want(t, res, 204)
	res, _ = send(t, "POST", srv.URL+"/api/ai/ask", `{"prompt":"x"}`)
	want(t, res, 400)
}

func TestAskClaude(t *testing.T) {
	t.Setenv("ANTHROPIC_API_KEY", "from-the-environment")
	reply := ""
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Header.Get("Authorization") != "Bearer k" {
			w.WriteHeader(401)
			io.WriteString(w, `{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}`)
			return
		}
		if r.URL.Path == "/v1/models" {
			io.WriteString(w, `{"data":[{"id":"claude-opus-5-6","type":"model"}],"has_more":false}`)
			return
		}
		b, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(b), `"stream":true`) || !strings.Contains(string(b), "the rules") {
			t.Errorf("unexpected request %s", b)
		}
		w.Header().Set("Content-Type", "text/event-stream")
		io.WriteString(w, reply)
	}))
	defer fake.Close()
	_, srv := startAI(t)
	set := func(key string) {
		send(t, "PUT", srv.URL+"/api/ai/settings", `{"provider":"anthropic","base":"`+fake.URL+`","model":"claude-opus-5-6","key":"`+key+`"}`)
	}
	set("k")
	_, body := send(t, "GET", srv.URL+"/api/ai/models", "")
	contains(t, body, "claude-opus-5-6")

	open := "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"id\":\"m\",\"type\":\"message\",\"role\":\"assistant\",\"content\":[],\"model\":\"x\",\"usage\":{\"input_tokens\":1,\"output_tokens\":1}}}\n\n"
	reply = open + "event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"héllo\\n\"}}\n\nevent: message_stop\ndata: {\"type\":\"message_stop\"}\n\n"
	_, body = send(t, "POST", srv.URL+"/api/ai/ask", `{"system":"the rules","prompt":"x"}`)
	contains(t, body, `{"text":"héllo\n"}`, `{"end":true}`)

	reply = open + "event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"refusal\"},\"usage\":{\"output_tokens\":1}}\n\n"
	_, body = send(t, "POST", srv.URL+"/api/ai/ask", `{"system":"the rules","prompt":"x"}`)
	contains(t, body, "declined")

	set("wrong")
	_, body = send(t, "POST", srv.URL+"/api/ai/ask", `{"system":"the rules","prompt":"x"}`)
	contains(t, body, "did not accept this key", "invalid x-api-key")
}

func TestAskOpenAIStyle(t *testing.T) {
	reply := ""
	fake := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/models" {
			io.WriteString(w, `{"data":[{"id":"models/b"},{"id":"a"}]}`)
			return
		}
		if r.Header.Get("Authorization") != "Bearer k" {
			w.WriteHeader(429)
			io.WriteString(w, `[{"error":{"message":"quota used up"}}]`)
			return
		}
		io.WriteString(w, reply)
	}))
	defer fake.Close()
	_, srv := startAI(t)
	set := func(key string) {
		send(t, "PUT", srv.URL+"/api/ai/settings", `{"provider":"other","base":"`+fake.URL+`/v1","model":"a","key":"`+key+`"}`)
	}
	set("k")
	_, body := send(t, "GET", srv.URL+"/api/ai/models", "")
	contains(t, body, `["a","b"]`)
	ask := func() string {
		_, body := send(t, "POST", srv.URL+"/api/ai/ask", `{"system":"s","prompt":"x"}`)
		return body
	}
	part := "data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\n"
	reply = part + "data: [DONE]\n"
	contains(t, ask(), `{"text":"hi"}`, `{"end":true}`)
	reply = part + "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n"
	contains(t, ask(), `{"end":true}`)
	reply = part // cut off
	contains(t, ask(), "connection was lost")
	set("other")
	contains(t, ask(), "reached a limit", "quota used up")
}

// answerNext plays the open page: it takes one call and answers it.
func answerNext(t *testing.T, base, text string) {
	go func() {
		req, _ := http.NewRequest("POST", base+"/api/ai/calls", nil)
		res, err := http.DefaultTransport.RoundTrip(req)
		if err != nil {
			t.Error(err)
			return
		}
		defer res.Body.Close()
		var call struct{ ID, Tool string }
		json.NewDecoder(res.Body).Decode(&call)
		reply, _ := json.Marshal(map[string]string{"text": call.Tool + ": " + text})
		req, _ = http.NewRequest("POST", base+"/api/ai/calls/"+call.ID, strings.NewReader(string(reply)))
		req.Header.Set("Content-Type", "application/json")
		if res, err := http.DefaultTransport.RoundTrip(req); err == nil {
			res.Body.Close()
		}
	}()
}

func TestMCP(t *testing.T) {
	_, srv := startAI(t)
	mcp := srv.URL + "/mcp"
	_, body := send(t, "POST", mcp, `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}`)
	contains(t, body, `"protocolVersion":"2025-06-18"`, "instructions")
	_, body = send(t, "POST", mcp, `{"jsonrpc":"2.0","id":"x","method":"tools/list"}`)
	contains(t, body, `"id":"x"`, "look_at_world", "read_next_part", "update_world")
	res, _ := send(t, "POST", mcp, `{"jsonrpc":"2.0","method":"notifications/initialized"}`)
	want(t, res, 202)
	call := `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"look_at_world","arguments":{}}}`
	res, body = send(t, "POST", mcp, call)
	if res.Header.Get("X-Not-Connected") == "" {
		t.Fatal("did not say that no page is listening")
	}
	contains(t, body, "not listening", `"isError":true`)
	answerNext(t, srv.URL, "fine")
	_, body = send(t, "POST", mcp, call)
	contains(t, body, "look_at_world: fine", `"isError":false`)
	res, _ = send(t, "POST", mcp, call, "Origin", "https://evil.example")
	want(t, res, 403)
	res, _ = send(t, "POST", srv.URL+"/api/ai/calls", "", "Origin", "https://evil.example")
	want(t, res, 403)
	res, _ = send(t, "GET", srv.URL+"/api/ai/calls", "")
	want(t, res, 405)
}

// The extension Claude runs, checked with the same messages Claude sends.
func TestClaudeExtension(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("needs Node.js")
	}
	cmd := exec.Command(node, "../claude-extension/server/index.js")
	in, _ := cmd.StdinPipe()
	out, _ := cmd.StdoutPipe()
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	defer cmd.Process.Kill()
	lines := bufio.NewReader(out)
	say := func(m string) string {
		io.WriteString(in, m+"\n")
		reply, _ := lines.ReadString('\n')
		return reply
	}
	contains(t, say(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}`), "instructions", `"id":1`)
	io.WriteString(in, `{"jsonrpc":"2.0","method":"notifications/initialized"}`+"\n")
	contains(t, say(`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`), "read_next_part")
	call := `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"read_next_part"}}`

	ln, running, err := listen(0, t.TempDir())
	if err != nil || running != "" {
		t.Skip("no free port")
	}
	srv := &http.Server{Handler: newHandler(&store{dir: t.TempDir()}, newAI(filepath.Join(t.TempDir(), "ai.json")))}
	go srv.Serve(ln)
	defer srv.Close()
	answerNext(t, "http://"+ln.Addr().String(), "through")
	contains(t, say(call), "read_next_part: through")
	srv.Close()
	contains(t, say(call), "is not open")
}
