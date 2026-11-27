package main

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// VaultRef is one workspace registered in vaults.json. It mirrors the Rust
// `vault_list::VaultEntry` (not the note `VaultEntry`): label, path and the
// optional presentation fields. Fields are serialised without omitempty so a
// nil pointer becomes JSON null exactly like the Rust serde output.
type VaultRef struct {
	Label      string  `json:"label"`
	Path       string  `json:"path"`
	Alias      *string `json:"alias"`
	ShortLabel *string `json:"shortLabel"`
	Color      *string `json:"color"`
	Icon       *string `json:"icon"`
	Mounted    *bool   `json:"mounted"`
}

// VaultList mirrors the Rust `vault_list::VaultList` persisted to vaults.json.
type VaultList struct {
	Vaults               []VaultRef `json:"vaults"`
	ActiveVault          *string    `json:"active_vault"`
	DefaultWorkspacePath *string    `json:"default_workspace_path"`
	HiddenDefaults       []string   `json:"hidden_defaults"`
}

func emptyVaultList() VaultList {
	return VaultList{Vaults: []VaultRef{}, HiddenDefaults: []string{}}
}

func expandOptionalTilde(path *string) *string {
	if path == nil {
		return nil
	}
	expanded := expandTilde(*path)
	return &expanded
}

// loadVaultListAt reads vaults.json, expanding ~ in every stored path. A missing
// file yields an empty list, matching Rust's VaultList::default().
func loadVaultListAt(path string) (VaultList, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return emptyVaultList(), nil
		}
		return VaultList{}, err
	}
	var list VaultList
	if err := json.Unmarshal(data, &list); err != nil {
		return VaultList{}, err
	}
	if list.Vaults == nil {
		list.Vaults = []VaultRef{}
	}
	if list.HiddenDefaults == nil {
		list.HiddenDefaults = []string{}
	}
	for i := range list.Vaults {
		list.Vaults[i].Path = expandTilde(list.Vaults[i].Path)
	}
	list.ActiveVault = expandOptionalTilde(list.ActiveVault)
	list.DefaultWorkspacePath = expandOptionalTilde(list.DefaultWorkspacePath)
	for i := range list.HiddenDefaults {
		list.HiddenDefaults[i] = expandTilde(list.HiddenDefaults[i])
	}
	return list, nil
}

func saveVaultListAt(path string, list VaultList) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	if list.Vaults == nil {
		list.Vaults = []VaultRef{}
	}
	if list.HiddenDefaults == nil {
		list.HiddenDefaults = []string{}
	}
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

// LoadVaultList returns the registered workspaces, expanding stored paths.
func (v Vaults) LoadVaultList() (VaultList, error) {
	path, err := v.resolve("vaults.json")
	if err != nil {
		return VaultList{}, err
	}
	return loadVaultListAt(path)
}

// SaveVaultList persists the workspace registry to the current namespace.
func (v Vaults) SaveVaultList(list VaultList) error {
	path, err := v.writePath("vaults.json")
	if err != nil {
		return err
	}
	return saveVaultListAt(path, list)
}
