// Worldbuilding Visualizer: a small local server that shows the app in your
// browser and saves your world to a plain file next to this program.
// It listens on this computer only. It connects to the internet only if you set
// up an AI service yourself and ask it to read your writing.
package main

import (
	"bufio"
	_ "embed"
	"errors"
	"flag"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

//go:embed ui/index.html
var page []byte

// The extension that connects the Claude desktop app, built by build.sh.
//
//go:embed ui/claude-extension.mcpb
var extension []byte

const (
	appID      = "worldbuilding-visualizer"
	appVersion = "1.1.0"
	firstPort  = 4747
	portTries  = 20
)

func main() {
	dataFlag := flag.String("data", "", "folder to keep your world in (default: \"My World\" next to this program)")
	noOpen := flag.Bool("no-open", false, "do not open the browser")
	port := flag.Int("port", 0, "use exactly this port")
	flag.Parse()

	if err := run(*dataFlag, *port, !*noOpen); err != nil {
		fmt.Fprintln(os.Stderr, "\nCould not start:", err)
		fmt.Fprint(os.Stderr, "Press Enter to close this window. ")
		bufio.NewReader(os.Stdin).ReadString('\n')
		os.Exit(1)
	}
}

func run(dataFlag string, port int, open bool) error {
	dir, err := dataDir(dataFlag)
	if err != nil {
		return err
	}
	st := &store{dir: dir}

	ln, running, err := listen(port, dir)
	if err != nil {
		return err
	}
	if running != "" {
		fmt.Println("Already running. Opening", running)
		if open {
			openBrowser(running)
		}
		return nil
	}

	addr := "http://" + ln.Addr().String()
	fmt.Println()
	fmt.Println("  Worldbuilding Visualizer is running.")
	fmt.Println()
	fmt.Println("  Open in your browser:  ", addr)
	fmt.Println("  Your world is saved in:", dir)
	fmt.Println()
	fmt.Println("  Keep this window open while you work. Close it when you are done.")
	fmt.Println()
	if open {
		openBrowser(addr)
	}
	srv := &http.Server{Handler: newHandler(st, newAI(defaultSettingsFile())), ReadHeaderTimeout: 10 * time.Second}
	return srv.Serve(ln)
}

// listen takes the first free port. If this same world is already being served,
// it returns that address instead, so a second double-click just reopens it.
func listen(port int, dir string) (net.Listener, string, error) {
	first, tries := firstPort, portTries
	if port != 0 {
		first, tries = port, 1
	}
	var lastErr error
	for p := first; p < first+tries; p++ {
		addr := fmt.Sprintf("127.0.0.1:%d", p)
		if servesWorld("http://"+addr, dir) {
			return nil, "http://" + addr, nil
		}
		ln, err := net.Listen("tcp", addr)
		if err == nil {
			return ln, "", nil
		}
		lastErr = err
	}
	return nil, "", fmt.Errorf("no free port was found: %w", lastErr)
}

func servesWorld(base, dir string) bool {
	client := &http.Client{Timeout: 700 * time.Millisecond, Transport: &http.Transport{Proxy: nil}}
	res, err := client.Get(base + "/api/ping?dir=" + url.QueryEscape(dir))
	if err != nil {
		return false
	}
	defer res.Body.Close()
	return res.StatusCode == http.StatusOK && res.Header.Get("X-App") == appID
}

// dataDir prefers a folder next to the program, so everything stays together.
// If the program was started from inside a zip preview (a temporary folder) or
// from a read-only place, the world goes to the home folder instead.
func dataDir(flagValue string) (string, error) {
	if flagValue != "" {
		abs, err := filepath.Abs(flagValue)
		if err != nil {
			return "", err
		}
		return abs, checkWritable(abs)
	}
	if exe, err := os.Executable(); err == nil {
		if real, err := filepath.EvalSymlinks(exe); err == nil {
			exe = real
		}
		if !inside(exe, os.TempDir()) {
			dir := filepath.Join(filepath.Dir(exe), "My World")
			if checkWritable(dir) == nil {
				return dir, nil
			}
		}
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(home, "Worldbuilding Visualizer", "My World")
	return dir, checkWritable(dir)
}

func inside(path, parent string) bool {
	if real, err := filepath.EvalSymlinks(parent); err == nil {
		parent = real
	}
	rel, err := filepath.Rel(parent, path)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func checkWritable(dir string) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, ".write-test-*")
	if err != nil {
		return fmt.Errorf("the folder %s cannot be written to: %w", dir, err)
	}
	return errors.Join(f.Close(), os.Remove(f.Name()))
}

func openBrowser(target string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", target)
	case "darwin":
		cmd = exec.Command("open", target)
	default:
		cmd = exec.Command("xdg-open", target)
	}
	if err := cmd.Start(); err != nil {
		fmt.Println("  (Could not open a browser. Copy the address above into one.)")
		return
	}
	go cmd.Wait()
}
