package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

func start(t *testing.T) (*store, *httptest.Server) {
	t.Helper()
	s := &store{dir: t.TempDir()}
	srv := httptest.NewServer(newHandler(s, newAI(filepath.Join(t.TempDir(), "ai.json"))))
	t.Cleanup(srv.Close)
	return s, srv
}

func send(t *testing.T, method, url, body string, headers ...string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(method, url, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	for i := 0; i < len(headers); i += 2 {
		if headers[i] == "Host" {
			req.Host = headers[i+1]
		} else {
			req.Header.Set(headers[i], headers[i+1])
		}
	}
	res, err := http.DefaultTransport.RoundTrip(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return res, string(b)
}

func want(t *testing.T, res *http.Response, status int) {
	t.Helper()
	if res.StatusCode != status {
		t.Fatalf("got status %d, want %d", res.StatusCode, status)
	}
}

func TestSaveLoadAndConflict(t *testing.T) {
	s, srv := start(t)
	api := srv.URL + "/api/data"

	res, _ := send(t, "GET", api, "")
	want(t, res, 204)

	res, _ = send(t, "PUT", api, `{"entities":[]}`)
	want(t, res, 204)
	rev := res.Header.Get("X-Revision")

	res, body := send(t, "GET", api, "")
	want(t, res, 200)
	if body != `{"entities":[]}` || res.Header.Get("X-Revision") != rev {
		t.Fatalf("loaded %q at revision %q", body, res.Header.Get("X-Revision"))
	}

	// A tab that has not seen the latest version must not overwrite it.
	res, _ = send(t, "PUT", api, `{"entities":[1]}`)
	want(t, res, 409)
	res, _ = send(t, "PUT", api, `{"entities":[2]}`, "X-Revision", rev)
	want(t, res, 204)

	res, _ = send(t, "PUT", api, `{"broken`, "X-Revision", res.Header.Get("X-Revision"))
	want(t, res, 400)
	if b, _ := os.ReadFile(s.worldFile()); string(b) != `{"entities":[2]}` {
		t.Fatalf("file holds %q", b)
	}
	if left, _ := filepath.Glob(filepath.Join(s.dir, ".*")); len(left) != 0 {
		t.Fatalf("temporary files left behind: %v", left)
	}
}

func TestHistory(t *testing.T) {
	_, srv := start(t)
	api := srv.URL + "/api/history"
	send(t, "POST", api, `{"label":"one","data":{"entities":[],"n":1}}`)
	send(t, "POST", api, `{"label":"two","data":{"entities":[],"n":2}}`)
	_, body := send(t, "GET", api, "")
	if strings.Count(body, `"id"`) != 2 || strings.Contains(body, `"n"`) {
		t.Fatalf("unexpected list %s", body)
	}
	id := strings.Split(strings.Split(body, `"id":"`)[1], `"`)[0]
	res, body := send(t, "GET", api+"/"+id, "")
	want(t, res, 200)
	if !strings.Contains(body, `"data":{`) {
		t.Fatalf("snapshot without data: %s", body)
	}
	res, _ = send(t, "GET", api+"/..%2fworld", "")
	want(t, res, 404)
	res, _ = send(t, "DELETE", api+"/..%2fworld", "")
	want(t, res, 404)
	res, _ = send(t, "DELETE", api+"/"+id, "")
	want(t, res, 204)
	if _, body = send(t, "GET", api, ""); strings.Count(body, `"id"`) != 1 {
		t.Fatalf("snapshot was not deleted: %s", body)
	}
}

func TestRefusesOtherSites(t *testing.T) {
	_, srv := start(t)
	api := srv.URL + "/api/data"
	res, _ := send(t, "GET", api, "", "Host", "evil.example:4747")
	want(t, res, 403)
	for _, origin := range []string{"https://evil.example", "null", "http://localhost:9999"} {
		res, _ = send(t, "PUT", api, `{"entities":[]}`, "Origin", origin)
		want(t, res, 403)
	}
	res, _ = send(t, "PUT", api, `{"entities":[]}`, "Content-Type", "text/plain")
	want(t, res, 415)
	res, _ = send(t, "PUT", api, `{"junk":true}`)
	want(t, res, 400)
	res, _ = send(t, "PUT", api, `{"entities":[]}`, "Origin", srv.URL)
	want(t, res, 204)
}

func TestManySavesAtOnce(t *testing.T) {
	s, srv := start(t)
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			res, _ := send(t, "PUT", srv.URL+"/api/data", `{"entities":[]}`)
			if res.StatusCode != 204 && res.StatusCode != 409 {
				t.Errorf("got status %d", res.StatusCode)
			}
		}()
	}
	wg.Wait()
	if b, _ := os.ReadFile(s.worldFile()); string(b) != `{"entities":[]}` {
		t.Fatalf("file holds %q", b)
	}
}

func TestSecondLaunchFindsTheRunningWorld(t *testing.T) {
	s, srv := start(t)
	if !servesWorld(srv.URL, s.dir) {
		t.Fatal("did not recognise its own world")
	}
	if servesWorld(srv.URL, t.TempDir()) {
		t.Fatal("mistook another world for its own")
	}
}

func TestTemporaryFolderIsDetected(t *testing.T) {
	if !inside(filepath.Join(os.TempDir(), "zip", "app.exe"), os.TempDir()) {
		t.Fatal("missed a program inside the temporary folder")
	}
	if inside(filepath.Join(filepath.Dir(os.TempDir()), "elsewhere", "app"), filepath.Join(os.TempDir(), "x")) {
		t.Fatal("wrongly flagged a program outside it")
	}
}
