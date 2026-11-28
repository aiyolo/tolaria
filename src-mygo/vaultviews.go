package main

import (
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

// ViewFile is one saved view in <vault>/views/*.yml, mirroring the Rust
// `ViewFile` (filename + definition). The definition is decoded loosely into
// maps and re-encoded to the JSON shape the frontend expects, preserving the
// nested filter tree and the optional presentation block.
type ViewFile struct {
	Filename   string         `json:"filename"`
	Definition map[string]any `json:"definition"`
}

const maxViewOrder = int64(1) << 62

// ListViews loads the saved views for a vault. Missing or empty views dir
// returns an empty slice; unparsable files are skipped.
func (v Vaults) ListViews(vaultPath string) ([]ViewFile, error) {
	root := expandTilde(strings.TrimSpace(vaultPath))
	info, err := os.Stat(root)
	if err != nil {
		return nil, errors.New("Vault path does not exist: " + root)
	}
	if !info.IsDir() {
		return nil, errors.New("Vault path is not a directory: " + root)
	}
	viewsDir := filepath.Join(root, "views")
	entries, err := os.ReadDir(viewsDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []ViewFile{}, nil
		}
		return nil, err
	}

	files := make([]ViewFile, 0)
	for _, de := range entries {
		if de.IsDir() || strings.ToLower(filepath.Ext(de.Name())) != ".yml" {
			continue
		}
		data, readErr := os.ReadFile(filepath.Join(viewsDir, de.Name()))
		if readErr != nil {
			continue
		}
		var def map[string]any
		if err := yaml.Unmarshal(data, &def); err != nil {
			continue // skip unparsable view files
		}
		if def == nil {
			continue
		}
		files = append(files, ViewFile{Filename: de.Name(), Definition: normalizeViewDefinition(def)})
	}

	sort.SliceStable(files, func(i, j int) bool {
		return viewOrder(files[i].Definition) < viewOrder(files[j].Definition)
	})
	return files, nil
}

// viewOrder extracts the numeric order field (missing -> very large, so
// unordered views sort last while keeping filename tiebreak).
func viewOrder(def map[string]any) int64 {
	if raw, ok := def["order"]; ok {
		switch t := raw.(type) {
		case int:
			return int64(t)
		case int64:
			return t
		case float64:
			return int64(t)
		}
	}
	return maxViewOrder
}

// normalizeViewDefinition reshapes the decoded YAML to the exact JSON shape:
// icon/color/sort default to null (not omitted), order omitted when unset,
// filters pass through, presentation passes through.
func normalizeViewDefinition(def map[string]any) map[string]any {
	out := map[string]any{}
	for k, v := range def {
		out[k] = v
	}
	if _, ok := out["icon"]; !ok {
		out["icon"] = nil
	}
	if _, ok := out["color"]; !ok {
		out["color"] = nil
	}
	if _, ok := out["sort"]; !ok {
		out["sort"] = nil
	}
	if raw, ok := out["order"]; ok && raw == nil {
		delete(out, "order")
	}
	if _, ok := out["name"]; !ok {
		out["name"] = ""
	}
	return out
}
