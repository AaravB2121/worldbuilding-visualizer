package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const maxBody = 200 << 20

// store keeps one world in dir/world.json and its snapshots in dir/history.
type store struct {
	dir string
	mu  sync.Mutex
}

func (s *store) worldFile() string  { return filepath.Join(s.dir, "world.json") }
func (s *store) historyDir() string { return filepath.Join(s.dir, "history") }

func revision(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:8])
}

// writeFile replaces a file in one step, so an interrupted save cannot damage it.
func writeFile(path string, b []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".saving-*")
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync()
	}
	err = errors.Join(err, f.Close())
	if err == nil {
		err = os.Rename(f.Name(), path)
	}
	if err != nil {
		os.Remove(f.Name())
	}
	return err
}

type snapshot struct {
	ID    string          `json:"id"`
	TS    int64           `json:"ts"`
	Label string          `json:"label"`
	Data  json.RawMessage `json:"data,omitempty"`
}

func newHandler(s *store, a *ai) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(page)
	})
	mux.HandleFunc("GET /api/ping", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-App", appID)
		if r.URL.Query().Get("dir") != s.dir {
			w.WriteHeader(http.StatusNotFound)
		}
	})
	mux.HandleFunc("GET /api/data", s.getWorld)
	mux.HandleFunc("PUT /api/data", s.putWorld)
	mux.HandleFunc("GET /api/history", s.listHistory)
	mux.HandleFunc("POST /api/history", s.addHistory)
	mux.HandleFunc("GET /api/history/{id}", s.getHistory)
	mux.HandleFunc("DELETE /api/history/{id}", s.deleteHistory)
	mux.HandleFunc("GET /claude-extension", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", `attachment; filename="worldbuilding-visualizer.mcpb"`)
		w.Write(extension)
	})
	a.routes(mux)
	return localOnly(mux)
}

// localOnly refuses requests that other websites could trigger: the address must
// be this computer's, and a write must come from the app's own page.
func localOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u, err := url.Parse("http://" + r.Host)
		if err != nil || (u.Hostname() != "127.0.0.1" && u.Hostname() != "localhost") {
			http.Error(w, "This app only answers on this computer.", http.StatusForbidden)
			return
		}
		if origin := r.Header.Get("Origin"); origin != "" && origin != "http://"+r.Host {
			http.Error(w, "Requests from other sites are not allowed.", http.StatusForbidden)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		r.Body = http.MaxBytesReader(w, r.Body, maxBody)
		next.ServeHTTP(w, r)
	})
}

func (s *store) getWorld(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, err := os.ReadFile(s.worldFile())
	if errors.Is(err, fs.ErrNotExist) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err != nil {
		fail(w, err)
		return
	}
	w.Header().Set("X-Revision", revision(b))
	w.Header().Set("Content-Type", "application/json")
	w.Write(b)
}

// putWorld saves only if the file is still the version the page last saw, so an
// old tab cannot overwrite newer work.
func (s *store) putWorld(w http.ResponseWriter, r *http.Request) {
	b, ok := readJSON(w, r)
	if !ok {
		return
	}
	if !isWorld(b) {
		http.Error(w, "That is not a world.", http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	current, err := os.ReadFile(s.worldFile())
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		fail(w, err)
		return
	}
	have := ""
	if err == nil {
		have = revision(current)
	}
	if r.Header.Get("X-Revision") != have {
		http.Error(w, "The world changed somewhere else.", http.StatusConflict)
		return
	}
	if err := writeFile(s.worldFile(), b); err != nil {
		fail(w, err)
		return
	}
	w.Header().Set("X-Revision", revision(b))
	w.WriteHeader(http.StatusNoContent)
}

func (s *store) listHistory(w http.ResponseWriter, r *http.Request) {
	list := []snapshot{}
	files, _ := filepath.Glob(filepath.Join(s.historyDir(), "*.json"))
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			continue
		}
		var snap snapshot
		if json.Unmarshal(b, &snap) != nil {
			continue
		}
		snap.ID, snap.Data = strings.TrimSuffix(filepath.Base(f), ".json"), nil
		list = append(list, snap)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].TS > list[j].TS })
	sendJSON(w, list)
}

// snapshotFile allows only plain numbers, so an id can never point elsewhere.
func (s *store) snapshotFile(r *http.Request) (string, bool) {
	id, err := strconv.ParseUint(r.PathValue("id"), 10, 63)
	return filepath.Join(s.historyDir(), strconv.FormatUint(id, 10)+".json"), err == nil
}

func (s *store) deleteHistory(w http.ResponseWriter, r *http.Request) {
	path, ok := s.snapshotFile(r)
	if !ok {
		http.NotFound(w, r)
		return
	}
	if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
		fail(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *store) getHistory(w http.ResponseWriter, r *http.Request) {
	path, ok := s.snapshotFile(r)
	if !ok {
		http.NotFound(w, r)
		return
	}
	b, err := os.ReadFile(path)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Write(b)
}

func (s *store) addHistory(w http.ResponseWriter, r *http.Request) {
	b, ok := readJSON(w, r)
	if !ok {
		return
	}
	var snap snapshot
	if err := json.Unmarshal(b, &snap); err != nil || !isWorld(snap.Data) {
		http.Error(w, "That is not a snapshot.", http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	snap.TS = time.Now().UnixMilli()
	path := ""
	for ; ; snap.TS++ {
		path = filepath.Join(s.historyDir(), strconv.FormatInt(snap.TS, 10)+".json")
		if _, err := os.Stat(path); errors.Is(err, fs.ErrNotExist) {
			break
		}
	}
	snap.ID = strconv.FormatInt(snap.TS, 10)
	out, err := json.Marshal(snap)
	if err == nil {
		err = writeFile(path, out)
	}
	if err != nil {
		fail(w, err)
		return
	}
	snap.Data = nil
	sendJSON(w, snap)
}

// isWorld keeps anything that is not a world from replacing one.
func isWorld(b []byte) bool {
	var world struct {
		Entities *[]json.RawMessage `json:"entities"`
	}
	return json.Unmarshal(b, &world) == nil && world.Entities != nil
}

func readJSON(w http.ResponseWriter, r *http.Request) ([]byte, bool) {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		http.Error(w, "Only JSON is accepted.", http.StatusUnsupportedMediaType)
		return nil, false
	}
	b, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "The world is too large to save.", http.StatusRequestEntityTooLarge)
		return nil, false
	}
	if !json.Valid(b) {
		http.Error(w, "That is not valid JSON.", http.StatusBadRequest)
		return nil, false
	}
	return b, true
}

func sendJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, err error) {
	http.Error(w, err.Error(), http.StatusInternalServerError)
}
