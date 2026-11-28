package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"
)

var hiddenDirNames = map[string]bool{".git": true, ".laputa": true, ".DS_Store": true}

func isHiddenDirName(name string) bool {
	return strings.HasPrefix(name, ".") || hiddenDirNames[name]
}

// isFolderTreeHiddenDir additionally prunes the `type` directory from the folder
// tree (but not from the entry scan).
func isFolderTreeHiddenDir(name string) bool {
	return isHiddenDirName(name) || name == "type"
}

func classifyFileKind(name string) string {
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(name), "."))
	if ext == "md" || ext == "markdown" {
		return "markdown"
	}
	if textExtensions[ext] {
		return "text"
	}
	lower := strings.ToLower(name)
	if extensionlessTextFiles[lower] {
		return "text"
	}
	return "binary"
}

var textExtensions = map[string]bool{
	"yml": true, "yaml": true, "json": true, "txt": true, "toml": true, "csv": true,
	"xml": true, "html": true, "htm": true, "css": true, "scss": true, "less": true,
	"ts": true, "tsx": true, "js": true, "jsx": true, "py": true, "rs": true,
	"sh": true, "bash": true, "zsh": true, "fish": true, "rb": true, "go": true,
	"java": true, "kt": true, "c": true, "cpp": true, "h": true, "hpp": true,
	"swift": true, "lua": true, "sql": true, "graphql": true, "env": true,
	"ini": true, "cfg": true, "conf": true, "properties": true, "mdx": true,
	"svelte": true, "vue": true, "astro": true, "tf": true, "hcl": true,
	"nix": true, "zig": true, "hs": true, "ml": true, "ex": true, "exs": true,
	"erl": true, "clj": true, "lisp": true, "el": true, "vim": true, "r": true,
	"jl": true, "ps1": true, "bat": true, "cmd": true,
}

var extensionlessTextFiles = map[string]bool{
	"makefile": true, "dockerfile": true, "rakefile": true, "gemfile": true,
	"procfile": true, "brewfile": true, ".gitignore": true, ".gitattributes": true,
	".editorconfig": true, ".env": true,
}

// parseNonMDEntry builds a minimal entry for a non-markdown file.
func parseNonMDEntry(path string, content string, info os.FileInfo) VaultEntry {
	entry := newVaultEntry()
	entry.Path = path
	entry.Filename = filepath.Base(path)
	entry.FileKind = classifyFileKind(entry.Filename)
	entry.FileSize = info.Size()
	entry.ModifiedAt = secondsPtr(info.ModTime())
	entry.CreatedAt = secondsPtr(info.ModTime())

	stem := entry.Filename
	ext := strings.ToLower(filepath.Ext(entry.Filename))
	if ext == ".yml" || ext == ".yaml" {
		// YAML files carry their display name as a top-level `name:` key; parse
		// the whole file as a flat mapping (no `---` block required).
		doc := frontmatterDoc{Fields: map[string]any{}}
		normalized := strings.ReplaceAll(strings.ReplaceAll(content, "\r\n", "\n"), "\ufeff", "")
		parseFrontmatterLines(strings.Split(normalized, "\n"), &doc)
		if name := newFMView(doc.Fields).str("name", "title"); name != nil && *name != "" {
			stem = *name
		} else {
			stem = strings.TrimSuffix(entry.Filename, filepath.Ext(entry.Filename))
		}
		entry.Title = stem
	} else {
		entry.Title = entry.Filename
	}
	return entry
}

// scanVault walks the vault, parses every non-hidden file into a VaultEntry, and
// sorts by modified time descending (entries with no mtime last).
func scanVault(vaultPath string) ([]VaultEntry, error) {
	info, err := os.Stat(vaultPath)
	if err != nil {
		return nil, errors.New("Vault path does not exist: " + vaultPath)
	}
	if !info.IsDir() {
		return nil, errors.New("Vault path is not a directory: " + vaultPath)
	}
	entries := make([]VaultEntry, 0)
	walkErr := filepath.WalkDir(vaultPath, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil // skip unreadable entries
		}
		if d.IsDir() {
			if path != vaultPath && isHiddenDirName(d.Name()) {
				return fs.SkipDir
			}
			return nil
		}
		name := d.Name()
		if strings.HasPrefix(name, ".") {
			return nil
		}
		fileInfo, statErr := d.Info()
		if statErr != nil {
			return nil
		}
		ext := strings.ToLower(filepath.Ext(name))
		if ext == ".md" || ext == ".markdown" {
			data, readErr := os.ReadFile(path)
			if readErr != nil {
				return nil
			}
			entries = append(entries, parseMarkdownEntry(path, string(data), fileInfo))
		} else {
			data, readErr := os.ReadFile(path)
			content := ""
			if readErr == nil {
				content = string(data)
			}
			entries = append(entries, parseNonMDEntry(path, content, fileInfo))
		}
		return nil
	})
	if walkErr != nil {
		return nil, walkErr
	}
	sort.SliceStable(entries, func(i, j int) bool {
		mi, mj := entries[i].ModifiedAt, entries[j].ModifiedAt
		if mi == nil {
			return false
		}
		if mj == nil {
			return true
		}
		return *mi > *mj
	})
	return entries, nil
}

// ---- folder tree -----------------------------------------------------------

// FolderNode mirrors the Rust `FolderNode` (name, vault-relative path, children).
type FolderNode struct {
	Name     string       `json:"name"`
	Path     string       `json:"path"`
	Children []FolderNode `json:"children"`
}

func buildFolderTree(vaultRoot string) ([]FolderNode, error) {
	info, err := os.Stat(vaultRoot)
	if err != nil || !info.IsDir() {
		return nil, errors.New("Not a directory: " + vaultRoot)
	}
	return buildFolderNodes(vaultRoot, vaultRoot), nil
}

func buildFolderNodes(vaultRoot, dir string) []FolderNode {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return []FolderNode{}
	}
	nodes := make([]FolderNode, 0)
	for _, de := range entries {
		if !de.IsDir() || isFolderTreeHiddenDir(de.Name()) {
			continue
		}
		childPath := filepath.Join(dir, de.Name())
		rel, relErr := filepath.Rel(vaultRoot, childPath)
		if relErr != nil {
			rel = de.Name()
		}
		nodes = append(nodes, FolderNode{
			Name:     de.Name(),
			Path:     filepath.ToSlash(rel),
			Children: buildFolderNodes(vaultRoot, childPath),
		})
	}
	sort.SliceStable(nodes, func(i, j int) bool {
		return strings.ToLower(nodes[i].Name) < strings.ToLower(nodes[j].Name)
	})
	return nodes
}

// ---- cache -----------------------------------------------------------------

type vaultCache struct {
	Version    int          `json:"version"`
	VaultPath  string       `json:"vault_path"`
	CommitHash string       `json:"commit_hash"`
	Entries    []VaultEntry `json:"entries"`
}

const vaultCacheVersion = 16

func vaultCacheDir() string {
	if dir := strings.TrimSpace(os.Getenv("LAPUTA_CACHE_DIR")); dir != "" {
		return dir
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return ""
	}
	return filepath.Join(home, ".laputa", "cache")
}

func vaultCachePath(vaultPath string) string {
	dir := vaultCacheDir()
	if dir == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(filepath.Clean(vaultPath)))
	name := hex.EncodeToString(sum[:8]) + ".json"
	return filepath.Join(dir, name)
}

func writeVaultCache(vaultPath string, entries []VaultEntry) {
	path := vaultCachePath(vaultPath)
	if path == "" {
		return
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return
	}
	payload := vaultCache{Version: vaultCacheVersion, VaultPath: filepath.Clean(vaultPath), CommitHash: "", Entries: entries}
	data, err := json.Marshal(payload)
	if err != nil {
		return
	}
	_ = os.WriteFile(path, data, 0o644)
}

func readVaultCache(vaultPath string) []VaultEntry {
	path := vaultCachePath(vaultPath)
	if path == "" {
		return nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	var payload vaultCache
	if err := json.Unmarshal(data, &payload); err != nil {
		return nil
	}
	if payload.Version != vaultCacheVersion || filepath.Clean(payload.VaultPath) != filepath.Clean(vaultPath) {
		return nil
	}
	return payload.Entries
}

// ---- bound commands --------------------------------------------------------

// ListVault scans a vault and returns its entries, refreshing the cache.
func (v Vaults) ListVault(path string) ([]VaultEntry, error) {
	entries, err := scanVault(expandTilde(path))
	if err != nil {
		return nil, err
	}
	writeVaultCache(expandTilde(path), entries)
	return entries, nil
}

// ReadVaultSnapshot returns the cached entries for a vault, or nil when there is
// no valid cache (the frontend then calls ListVault).
func (v Vaults) ReadVaultSnapshot(path string) (*[]VaultEntry, error) {
	entries := readVaultCache(expandTilde(path))
	if entries == nil {
		return nil, nil
	}
	return &entries, nil
}

// ListVaultFolders returns the folder tree (name/path/children).
func (v Vaults) ListVaultFolders(path string) ([]FolderNode, error) {
	return buildFolderTree(expandTilde(path))
}

// GetNoteContent returns the raw UTF-8 text of a note. When vaultPath is given
// it is used as the boundary root; otherwise the configured active vault is.
func (v Vaults) GetNoteContent(path string, vaultPath string) (string, error) {
	target := expandTilde(path)
	root := expandTilde(strings.TrimSpace(vaultPath))
	if root == "" {
		active, err := v.activeVaultRoot()
		if err != nil {
			return "", err
		}
		root = active
	}
	if root != "" && !pathWithinDir(root, target) {
		return "", errors.New("Path must stay inside the active vault")
	}
	info, err := os.Stat(target)
	if err != nil {
		return "", errors.New("File does not exist: " + target)
	}
	if info.IsDir() {
		return "", errors.New("Path is not a file: " + target)
	}
	data, err := os.ReadFile(target)
	if err != nil {
		return "", errors.New("Failed to read " + target)
	}
	if !utf8.Valid(data) {
		return "", errors.New("File is not valid UTF-8 text: " + target)
	}
	return string(data), nil
}

func (v Vaults) activeVaultRoot() (string, error) {
	list, err := v.LoadVaultList()
	if err != nil {
		return "", err
	}
	if list.ActiveVault == nil {
		return "", nil
	}
	return filepath.Clean(*list.ActiveVault), nil
}

func pathWithinDir(dir, target string) bool {
	rel, err := filepath.Rel(dir, target)
	if err != nil {
		return false
	}
	return rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}
