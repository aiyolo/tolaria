package main

import (
	"os"
	"path/filepath"

	"github.com/egoist/mygo"
)

// userDataDirName is the Tauri bundle identifier. Keeping the same directory
// name means an in-place upgrade from the Tauri build keeps the existing
// vaults.json, settings and caches readable.
const userDataDirName = "club.refactoring.tolaria"

// resolveUserDataDir selects the application data directory, points MyGo's own
// paths at it, and returns it. On Windows os.UserConfigDir is %APPDATA%, which
// matches Tauri's app data directory for this identifier.
func resolveUserDataDir() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, userDataDirName)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	mygo.App.SetPath(mygo.PathUserData, dir)
	mygo.App.SetPath(mygo.PathCache, filepath.Join(dir, "cache"))
	mygo.App.SetPath(mygo.PathLogs, filepath.Join(dir, "logs"))
	return dir, nil
}
