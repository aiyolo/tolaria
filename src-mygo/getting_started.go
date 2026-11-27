package main

import (
	"os"
	"path/filepath"
)

// defaultVaultPath returns the default "Getting Started" vault location under
// the user's Documents directory, mirroring vault::default_vault_path().
func defaultVaultPath() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(home, "Documents", "Getting Started"), nil
}

var gettingStartedConfigFiles = []string{"type.md", "note.md"}
var gettingStartedTemplateMarkers = []string{
	"welcome.md",
	filepath.Join("views", "active-projects.yml"),
}

// vaultExists reports whether path is a usable vault. Ordinary directories count
// immediately; the canonical Getting Started directory must also contain its
// config files and a template marker so a half-created one is treated as absent.
func vaultExists(path string) bool {
	path = expandTilde(path)
	info, err := os.Stat(path)
	if err != nil || !info.IsDir() {
		return false
	}
	defaultPath, derr := defaultVaultPath()
	if derr != nil || filepath.Clean(defaultPath) != filepath.Clean(path) {
		return true
	}
	for _, f := range gettingStartedConfigFiles {
		info, statErr := os.Stat(filepath.Join(path, f))
		if statErr != nil || info.IsDir() {
			return false
		}
	}
	for _, marker := range gettingStartedTemplateMarkers {
		if info, statErr := os.Stat(filepath.Join(path, marker)); statErr == nil && !info.IsDir() {
			return true
		}
	}
	return false
}

// GetDefaultVaultPath returns the default Getting Started vault path.
func (v Vaults) GetDefaultVaultPath() (string, error) {
	return defaultVaultPath()
}

// CheckVaultExists reports whether a path is a usable vault.
func (v Vaults) CheckVaultExists(path string) bool {
	return vaultExists(path)
}
