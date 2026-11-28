package main

import (
	"context"
	"errors"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"

	"tolaria/mygo/internal/applog"
)

// VaultChangedPayload is the event shape the frontend's useVaultWatcher expects
// (serde rename_all=camelCase in the Rust watcher).
type VaultChangedPayload struct {
	VaultPath string   `json:"vaultPath"`
	Paths     []string `json:"paths"`
}

// vaultChangedEvent notifies the page that files in a vault changed on disk
// (outside the app or through it), so it can refresh the affected notes.
var vaultChangedEvent = mygo.NewEvent[VaultChangedPayload]("vault-changed")

// vaultWatcher filters the stream mygo.WatchFiles produces, mirroring the Rust
// watcher rules: ignore .git/node_modules and editor temp files, only report
// files, deduplicate a batch's paths.
type vaultWatcher struct {
	root   string
	cancel context.CancelFunc
	done   chan struct{}
}

var (
	watchersMu sync.Mutex
	watchers   = map[string]*vaultWatcher{}
)

var watcherTempExact = map[string]bool{
	".DS_Store": true, ".tolaria-rename-txn": true, ".tolaria-save-tmp": true,
}

// ignoreWatchPath mirrors the Rust ignore rules for vault watches. mygo asks
// about directories; temp-file filtering happens per event below.
func ignoreWatchPath(rel string, isDir bool) bool {
	if !isDir {
		return false
	}
	name := path.Base(rel)
	return name == ".git" || name == "node_modules" || name == ".laputa"
}

func isTempFileName(name string) bool {
	if watcherTempExact[name] {
		return true
	}
	if strings.HasPrefix(name, ".#") || strings.HasPrefix(name, ".gitstatus.") ||
		strings.HasPrefix(name, ".tolaria-save-") {
		return true
	}
	for _, suffix := range []string{"~", ".tmp", ".swp", ".swx", ".icloud"} {
		if strings.HasSuffix(name, suffix) {
			return true
		}
	}
	return false
}

// StartVaultWatcher begins a recursive watch of a vault directory, emitting
// `vault-changed` to the calling window with the absolute changed paths.
// Called once per window/watch root; duplicates for the same root are cheap.
func (v Vaults) StartVaultWatcher(path string) error {
	vault := expandTilde(strings.TrimSpace(path))
	if vault == "" {
		return errors.New("Vault path is required")
	}
	if !dirExists(vault) {
		return errors.New("Vault path is not a directory: " + vault)
	}
	applog.Info("start_vault_watcher: %s", vault)

	watchersMu.Lock()
	if _, ok := watchers[vault]; ok {
		watchersMu.Unlock()
		return nil
	}
	watchersMu.Unlock()

	ctx, cancel := context.WithCancel(context.Background())
	w, werr := mygo.WatchFiles(ctx, vault, mygo.FileWatchOptions{
		Recursive: true,
		Ignore:    ignoreWatchPath,
		Debounce:  50 * time.Millisecond,
		MaxDelay:  400 * time.Millisecond,
	})
	if werr != nil {
		cancel()
		return errors.New("Failed to create vault watcher: " + werr.Error())
	}

	vw := &vaultWatcher{root: vault, cancel: cancel, done: make(chan struct{})}
	watchersMu.Lock()
	// Another caller may have started the same root meanwhile; keep theirs.
	if _, ok := watchers[vault]; ok {
		watchersMu.Unlock()
		cancel()
		_ = w.Close()
		return nil
	}
	watchers[vault] = vw
	watchersMu.Unlock()

	go func() {
		defer close(vw.done)
		for {
			events, nerr := w.Next(ctx)
			if nerr != nil {
				applog.Info("vault watcher stopped: %v", nerr)
				return
			}
			changed := changedFilePaths(vault, events)
			if len(changed) == 0 {
				continue
			}
			applog.Info("vault-changed: %d paths (%s ...)", len(changed), changed[0])
			_ = vaultChangedEvent.Emit(getMainWindow(), VaultChangedPayload{
				VaultPath: vault,
				Paths:     changed,
			})
		}
	}()
	return nil
}

// StopVaultWatcher stops the watch owned by the calling window. With a single
// main window this simply stops the root; per-owner refcounting arrives with
// multi-window support.
func (v Vaults) StopVaultWatcher() error {
	watchersMu.Lock()
	defer watchersMu.Unlock()
	for root, w := range watchers {
		w.cancel()
		delete(watchers, root)
	}
	return nil
}

// changedFilePaths converts watch events to absolute changed file paths,
// skipping directories and temp files and deduplicating.
func changedFilePaths(vaultRoot string, events []mygo.FileEvent) []string {
	seen := map[string]bool{}
	var out []string
	for _, ev := range events {
		if ev.IsDir {
			continue
		}
		name := path.Base(ev.Path)
		if isTempFileName(name) {
			continue
		}
		full := filepath.Join(vaultRoot, filepath.FromSlash(ev.Path))
		if seen[full] {
			continue
		}
		seen[full] = true
		out = append(out, full)
	}
	return out
}

func dirExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}
