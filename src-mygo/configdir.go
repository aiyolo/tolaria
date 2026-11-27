package main

import (
	"os"
	"path/filepath"
	"strings"
)

// The Tauri app stored settings, vaults and the rest under a namespaced config
// directory (see mcp-server/app-config-policy.json). To keep existing users'
// data on an in-place upgrade, the Go services read from and write to the same
// namespace the Rust app used:
//
//	current namespace:  com.tolaria.app
//	legacy namespace:   com.laputa.app
//
// On Windows the preferred config root and the platform config root are both
// %APPDATA%, so the effective read order is:
//
//	%APPDATA%/com.tolaria.app/<file>  (preferred, written here)
//	%APPDATA%/com.laputa.app/<file>   (legacy fallback, read-only)
const (
	currentNamespace = "com.tolaria.app"
	legacyNamespace  = "com.laputa.app"
	// devNamespace matches the policy's development namespace; a
	// TOLARIA_APP_CONFIG_NAMESPACE override selects it for local dev.
	devNamespace = "com.tolaria.app.dev"

	envNamespaceOverride = "TOLARIA_APP_CONFIG_NAMESPACE"
	envConfigRoot        = "TOLARIA_CONFIG_ROOT"
)

// activeNamespace returns the namespace selected for writes, honouring the
// same override the Rust app used for development builds.
func activeNamespace() string {
	if strings.TrimSpace(os.Getenv(envNamespaceOverride)) == devNamespace {
		return devNamespace
	}
	return currentNamespace
}

// configRoot returns the directory that namespaced config folders live under.
// It mirrors the Rust resolver: an explicit XDG_CONFIG_HOME (absolute) wins,
// otherwise the platform config dir (on Windows that is %APPDATA%).
func configRoot() (string, error) {
	if root := strings.TrimSpace(os.Getenv(envConfigRoot)); root != "" {
		return root, nil
	}
	if xdg := strings.TrimSpace(os.Getenv("XDG_CONFIG_HOME")); xdg != "" && filepath.IsAbs(xdg) {
		return xdg, nil
	}
	return os.UserConfigDir()
}

// configReadDirs lists namespaced config directories in priority order for
// reads: current, then legacy. The write target is always the first entry.
func configReadDirs() ([]string, error) {
	root, err := configRoot()
	if err != nil {
		return nil, err
	}
	current := filepath.Join(root, activeNamespace())
	var dirs []string
	dirs = append(dirs, current)
	legacy := filepath.Join(root, legacyNamespace)
	if legacy != current {
		dirs = append(dirs, legacy)
	}
	return dirs, nil
}

// resolveConfigFile returns the first existing path for file across the read
// order, or the preferred (current-namespace) path when none exists yet.
func resolveConfigFile(file string) (string, error) {
	dirs, err := configReadDirs()
	if err != nil {
		return "", err
	}
	for _, dir := range dirs {
		candidate := filepath.Join(dir, file)
		if info, statErr := os.Stat(candidate); statErr == nil && !info.IsDir() {
			return candidate, nil
		}
	}
	return filepath.Join(dirs[0], file), nil
}

// preferredConfigFile returns the write-target path (current namespace).
func preferredConfigFile(file string) (string, error) {
	dirs, err := configReadDirs()
	if err != nil {
		return "", err
	}
	return filepath.Join(dirs[0], file), nil
}

// expandTilde expands a leading "~" to the user's home directory. It mirrors
// the Rust expand_tilde behaviour used when loading vault paths.
func expandTilde(path string) string {
	if path == "~" || strings.HasPrefix(path, "~/") || strings.HasPrefix(path, `~\`) {
		if home, err := os.UserHomeDir(); err == nil {
			if path == "~" {
				return home
			}
			return filepath.Join(home, path[2:])
		}
	}
	return path
}
