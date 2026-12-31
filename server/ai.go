package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/anthropics/anthropic-sdk-go/v2/option"
)

// aiSettings is the one place this program may connect to, and only when the
// author asks the AI to read. It is kept in the user's settings folder rather
// than in "My World", so copying or sharing a world never shares the key.
type aiSettings struct {
	Provider string `json:"provider"` // "anthropic", or anything else for an OpenAI-style address
	Base     string `json:"base"`     // empty: the Claude API's own address
	Model    string `json:"model"`
	Key      string `json:"key,omitempty"`
}

type ai struct {
	file  string
	mu    sync.Mutex
	calls chan *toolCall

	waitingMu sync.Mutex
	waiting   map[string]*toolCall
	takeCall  time.Duration // how long a tool call waits for the open page
	finish    time.Duration // and then for its result
}

func newAI(settingsFile string) *ai {
	return &ai{file: settingsFile, calls: make(chan *toolCall), waiting: map[string]*toolCall{}, takeCall: 8 * time.Second, finish: 50 * time.Second}
}

func defaultSettingsFile() string {
	dir, err := os.UserConfigDir()
	if err != nil {
		dir = "."
	}
	return filepath.Join(dir, appID, "ai.json")
}

func (a *ai) routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/ai/settings", func(w http.ResponseWriter, r *http.Request) {
		s, err := a.load()
		if err != nil {
			fail(w, err)
			return
		}
		sendSettings(w, s)
	})
	mux.HandleFunc("PUT /api/ai/settings", a.putSettings)
	mux.HandleFunc("DELETE /api/ai/settings", func(w http.ResponseWriter, r *http.Request) {
		a.mu.Lock()
		defer a.mu.Unlock()
		if err := os.Remove(a.file); err != nil && !errors.Is(err, fs.ErrNotExist) {
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("GET /api/ai/models", a.models)
	mux.HandleFunc("POST /api/ai/ask", a.ask)
	mux.HandleFunc("POST /api/ai/calls", a.nextCall)
	mux.HandleFunc("POST /api/ai/calls/{id}", a.answerCall)
	mux.HandleFunc("POST /mcp", a.mcp)
}

func (a *ai) load() (aiSettings, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	var s aiSettings
	b, err := os.ReadFile(a.file)
	if errors.Is(err, fs.ErrNotExist) {
		return s, nil
	}
	if err == nil {
		err = json.Unmarshal(b, &s)
	}
	return s, err
}

// The key itself never goes back to the page.
func sendSettings(w http.ResponseWriter, s aiSettings) {
	sendJSON(w, map[string]any{"provider": s.Provider, "base": s.Base, "model": s.Model, "hasKey": s.Key != ""})
}

func (a *ai) putSettings(w http.ResponseWriter, r *http.Request) {
	b, ok := readJSON(w, r)
	if !ok {
		return
	}
	var next aiSettings
	if err := json.Unmarshal(b, &next); err != nil {
		http.Error(w, "Those settings could not be read.", http.StatusBadRequest)
		return
	}
	next.Base = strings.TrimRight(strings.TrimSpace(next.Base), "/")
	next.Key = strings.TrimSpace(next.Key)
	if err := checkBase(next); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	old, err := a.load()
	if err != nil {
		old = aiSettings{} // unreadable settings are replaced
	}
	// A saved key is only ever used at the address it was entered for.
	if next.Key == "" && old.Provider == next.Provider && old.Base == next.Base {
		next.Key = old.Key
	}
	out, err := json.Marshal(next)
	if err == nil {
		a.mu.Lock()
		err = writeFile(a.file, out) // created readable by this user only
		a.mu.Unlock()
	}
	if err != nil {
		fail(w, err)
		return
	}
	sendSettings(w, next)
}

func checkBase(s aiSettings) error {
	if s.Provider == "anthropic" && s.Base == "" {
		return nil
	}
	u, err := url.Parse(s.Base)
	if err != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
		return errors.New("The address has to start with https://, or http:// for an AI on this computer.")
	}
	if u.Scheme == "http" && u.Hostname() != "localhost" && u.Hostname() != "127.0.0.1" && u.Hostname() != "::1" {
		return errors.New("Only an AI on this computer can use http://. Anything else needs https://, so your writing is not sent unprotected.")
	}
	return nil
}

func claude(s aiSettings) anthropic.Client {
	// Only the key entered in the app is used, never one found on the computer.
	opts := []option.RequestOption{option.WithoutEnvironmentDefaults(), option.WithAPIKey(s.Key)}
	if s.Base != "" {
		opts = append(opts, option.WithBaseURL(s.Base))
	}
	return anthropic.NewClient(opts...)
}

func (a *ai) ready(w http.ResponseWriter) (aiSettings, bool) {
	s, err := a.load()
	if err == nil && (s.Provider == "" || (s.Provider == "anthropic" && s.Key == "")) {
		err = errors.New("No AI is set up yet.")
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return s, false
	}
	return s, true
}

func (a *ai) models(w http.ResponseWriter, r *http.Request) {
	s, ok := a.ready(w)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	ids := []string{}
	if s.Provider == "anthropic" {
		client := claude(s)
		list, err := client.Models.List(ctx, anthropic.ModelListParams{Limit: anthropic.Int(100)})
		if err != nil {
			http.Error(w, explain(err), http.StatusBadGateway)
			return
		}
		for _, m := range list.Data {
			ids = append(ids, m.ID)
		}
	} else {
		res, err := s.openAIStyle(ctx, "GET", "/models", nil)
		if err != nil {
			http.Error(w, explain(err), http.StatusBadGateway)
			return
		}
		defer res.Body.Close()
		var list struct {
			Data []struct {
				ID string `json:"id"`
			} `json:"data"`
		}
		if err := json.NewDecoder(io.LimitReader(res.Body, 10<<20)).Decode(&list); err != nil {
			http.Error(w, "That address answered, but not like an AI service.", http.StatusBadGateway)
			return
		}
		for _, m := range list.Data {
			ids = append(ids, strings.TrimPrefix(m.ID, "models/"))
		}
		sort.Strings(ids)
	}
	sendJSON(w, ids)
}

// ask passes one request to the chosen AI and streams the reply back as lines of
// {"text":…}, ending with {"end":true} or {"error":…}.
func (a *ai) ask(w http.ResponseWriter, r *http.Request) {
	b, ok := readJSON(w, r)
	if !ok {
		return
	}
	var q struct{ System, Prompt string }
	if json.Unmarshal(b, &q) != nil || q.Prompt == "" {
		http.Error(w, "There was nothing to ask.", http.StatusBadRequest)
		return
	}
	s, ok := a.ready(w)
	if !ok {
		return
	}
	w.Header().Set("Content-Type", "application/x-ndjson")
	out := json.NewEncoder(w)
	send := func(v map[string]any) error {
		if err := out.Encode(v); err != nil {
			return err
		}
		return http.NewResponseController(w).Flush()
	}
	text := func(t string) error { return send(map[string]any{"text": t}) }
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Minute)
	defer cancel()
	var err error
	if s.Provider == "anthropic" {
		err = s.askClaude(ctx, q.System, q.Prompt, text)
	} else {
		err = s.askOpenAIStyle(ctx, q.System, q.Prompt, text)
	}
	if err != nil {
		send(map[string]any{"error": explain(err)})
		return
	}
	send(map[string]any{"end": true})
}

var errDeclined = errors.New("The AI declined to read this part, so nothing was changed. Untick that text, or try another model.")

func (s aiSettings) askClaude(ctx context.Context, system, prompt string, text func(string) error) error {
	client := claude(s)
	stream := client.Messages.NewStreaming(ctx, anthropic.MessageNewParams{
		Model:     anthropic.Model(s.Model),
		MaxTokens: 64000,
		// The rules are the same for every part, so they are read from the cache.
		System:   []anthropic.TextBlockParam{{Text: system, CacheControl: anthropic.NewCacheControlEphemeralParam()}},
		Messages: []anthropic.MessageParam{anthropic.NewUserMessage(anthropic.NewTextBlock(prompt))},
	})
	defer stream.Close()
	for stream.Next() {
		switch event := stream.Current().AsAny().(type) {
		case anthropic.ContentBlockDeltaEvent:
			if d, ok := event.Delta.AsAny().(anthropic.TextDelta); ok {
				if err := text(d.Text); err != nil {
					return err
				}
			}
		case anthropic.MessageDeltaEvent:
			if event.Delta.StopReason == anthropic.StopReasonRefusal {
				return errDeclined
			}
		}
	}
	return stream.Err()
}

type statusError struct {
	code int
	body string
}

func (e *statusError) Error() string { return e.body }

// openAIStyle calls the interface that OpenAI, Gemini, Ollama, LM Studio,
// OpenRouter and many others share.
func (s aiSettings) openAIStyle(ctx context.Context, method, path string, body []byte) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, method, s.Base+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if s.Key != "" {
		req.Header.Set("Authorization", "Bearer "+s.Key)
	}
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		defer res.Body.Close()
		b, _ := io.ReadAll(io.LimitReader(res.Body, 4000))
		return nil, &statusError{res.StatusCode, string(b)}
	}
	return res, nil
}

func (s aiSettings) askOpenAIStyle(ctx context.Context, system, prompt string, text func(string) error) error {
	body, err := json.Marshal(map[string]any{
		"model": s.Model, "stream": true,
		"messages": []map[string]string{{"role": "system", "content": system}, {"role": "user", "content": prompt}},
	})
	if err != nil {
		return err
	}
	res, err := s.openAIStyle(ctx, "POST", "/chat/completions", body)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	lines := bufio.NewScanner(res.Body)
	lines.Buffer(make([]byte, 64<<10), 10<<20)
	finished := false
	for lines.Scan() {
		data, ok := strings.CutPrefix(lines.Text(), "data:")
		if !ok {
			continue
		}
		data = strings.TrimSpace(data)
		if data == "[DONE]" {
			return nil
		}
		var chunk struct {
			Choices []struct {
				Delta struct {
					Content string `json:"content"`
				} `json:"delta"`
				FinishReason string `json:"finish_reason"`
			} `json:"choices"`
			Error json.RawMessage `json:"error"`
		}
		if json.Unmarshal([]byte(data), &chunk) != nil {
			continue
		}
		if len(chunk.Error) > 0 && string(chunk.Error) != "null" {
			return &statusError{0, string(chunk.Error)}
		}
		for _, c := range chunk.Choices {
			if c.Delta.Content != "" {
				if err := text(c.Delta.Content); err != nil {
					return err
				}
			}
			if c.FinishReason == "content_filter" {
				return errDeclined
			}
			finished = finished || c.FinishReason != ""
		}
	}
	if err := lines.Err(); err != nil {
		return err
	}
	if !finished {
		return errors.New("The connection was lost before the reply finished.")
	}
	return nil
}

// explain turns a failure into something a writer can act on.
func explain(err error) string {
	code, detail := 0, ""
	var fromClaude *anthropic.Error
	var status *statusError
	switch {
	case errors.As(err, &fromClaude):
		code, detail = fromClaude.StatusCode, message([]byte(fromClaude.RawJSON()))
	case errors.As(err, &status):
		code, detail = status.code, message([]byte(status.body))
	case errors.Is(err, errDeclined):
		return err.Error()
	case errors.Is(err, context.DeadlineExceeded):
		return "The AI took too long to answer. Try again in a moment."
	default:
		var netErr *url.Error
		if errors.As(err, &netErr) {
			return "The AI could not be reached. Check your internet connection, or that the AI program on this computer is running. (" + netErr.Err.Error() + ")"
		}
		return err.Error()
	}
	switch code {
	case 401, 403:
		return "The AI service did not accept this key. " + detail
	case 402:
		return "The AI service says this account has no credit left. " + detail
	case 404:
		return "The AI service does not know this model or address. " + detail
	case 429:
		return "The AI service says you have reached a limit. Wait a little, or check the credit on your account. " + detail
	case 500, 502, 503, 504, 529:
		return "The AI service is busy or down right now. Try again in a few minutes. " + detail
	}
	return "The AI service could not do this. " + detail
}

// message finds the readable part of an error reply, whatever its exact shape.
func message(body []byte) string {
	var list []json.RawMessage
	if json.Unmarshal(body, &list) == nil && len(list) > 0 {
		body = list[0]
	}
	var e struct {
		Message string          `json:"message"`
		Error   json.RawMessage `json:"error"`
	}
	if json.Unmarshal(body, &e) == nil {
		var inner struct {
			Message string `json:"message"`
		}
		var plain string
		if json.Unmarshal(e.Error, &inner) == nil && inner.Message != "" {
			return inner.Message
		}
		if json.Unmarshal(e.Error, &plain) == nil && plain != "" {
			return plain
		}
		if e.Message != "" {
			return e.Message
		}
	}
	return fmt.Sprintf("%.300s", strings.TrimSpace(string(body)))
}
