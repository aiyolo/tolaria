package main

import "path/filepath"

// Vaults is the read-only business service bound to the frontend. Phase 3 wires
// settings, the workspace registry, path helpers and (in later steps) the vault
// scan, folders, note content and search. It mirrors the Rust command surface so
// the unchanged frontend calls resolve to the same JSON.
//
// Methods take no constructor state so they can be registered before the data
// directory is known (the `mygo generate` pass binds services before resolving
// paths). ConfigDir is a test/DI hook: when empty the process-wide namespaced
// config directory is used.
type Vaults struct {
	ConfigDir string
}

// resolve returns the read path for a config file: an explicit ConfigDir when
// set (tests), otherwise the existing-or-preferred namespaced path.
func (v Vaults) resolve(file string) (string, error) {
	if v.ConfigDir != "" {
		return filepath.Join(v.ConfigDir, file), nil
	}
	return resolveConfigFile(file)
}

// writePath returns the write target for a config file.
func (v Vaults) writePath(file string) (string, error) {
	if v.ConfigDir != "" {
		return filepath.Join(v.ConfigDir, file), nil
	}
	return preferredConfigFile(file)
}
