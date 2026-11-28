package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

const sampleNote = `---
title: Build Laputa App
type: Project
status: Active
aliases: [laputa, "the app"]
belongs_to:
  - "[[q1-2026]]"
related_to:
  - "[[software-development]]"
tags: [Tauri, React]
_icon: rocket
color: blue
_order: 3
_organized: true
---

# Build Laputa App

This paragraph has **bold** and a wiki-link to [[Matteo Cellini]] and [[q1-2026]].

## Details
See [[Stock Screener]] too.
`

func TestParseMarkdownEntryFields(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "laputa.md")
	writeFile(t, path, sampleNote)
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	e := parseMarkdownEntry(path, sampleNote, info)

	if e.Title != "Build Laputa App" {
		t.Fatalf("title = %q", e.Title)
	}
	if e.IsA == nil || *e.IsA != "Project" {
		t.Fatalf("isA = %v", e.IsA)
	}
	if e.Status == nil || *e.Status != "Active" {
		t.Fatalf("status = %v", e.Status)
	}
	if len(e.Aliases) != 2 || e.Aliases[0] != "laputa" || e.Aliases[1] != "the app" {
		t.Fatalf("aliases = %v", e.Aliases)
	}
	if len(e.BelongsTo) != 1 || e.BelongsTo[0] != "[[q1-2026]]" {
		t.Fatalf("belongsTo = %v", e.BelongsTo)
	}
	if len(e.RelatedTo) != 1 || e.RelatedTo[0] != "[[software-development]]" {
		t.Fatalf("relatedTo = %v", e.RelatedTo)
	}
	if e.Icon == nil || *e.Icon != "rocket" {
		t.Fatalf("icon = %v", e.Icon)
	}
	if e.Color == nil || *e.Color != "blue" {
		t.Fatalf("color = %v", e.Color)
	}
	if e.Order == nil || *e.Order != 3 {
		t.Fatalf("order = %v", e.Order)
	}
	if !e.Organized {
		t.Fatal("organized should be true")
	}
	if e.FileKind != "markdown" || !e.HasH1 {
		t.Fatalf("fileKind=%q hasH1=%v", e.FileKind, e.HasH1)
	}
	// relationships: belongs_to keeps brackets, plus Type backlink.
	if got := e.Relationships["belongs_to"]; len(got) != 1 || got[0] != "[[q1-2026]]" {
		t.Fatalf("rel belongs_to = %v", got)
	}
	if got := e.Relationships["Type"]; len(got) != 1 || got[0] != "[[project]]" {
		t.Fatalf("rel Type = %v", got)
	}
	// properties: tags array, no wikilink arrays.
	if tags, ok := e.Properties["tags"].([]string); !ok || len(tags) != 2 {
		t.Fatalf("properties.tags = %v (%T)", e.Properties["tags"], e.Properties["tags"])
	}
	// outgoing links sorted, brackets stripped.
	want := []string{"Matteo Cellini", "Stock Screener", "q1-2026"}
	if strings.Join(e.OutgoingLinks, ",") != strings.Join(want, ",") {
		t.Fatalf("outgoing = %v want %v", e.OutgoingLinks, want)
	}
	if e.Snippet == "" || strings.Contains(e.Snippet, "#") {
		t.Fatalf("snippet = %q", e.Snippet)
	}
	if e.WordCount <= 0 {
		t.Fatalf("wordCount = %d", e.WordCount)
	}
	if e.FileSize == 0 || e.ModifiedAt == nil {
		t.Fatalf("size=%d modified=%v", e.FileSize, e.ModifiedAt)
	}
}

func TestTitleFallbacks(t *testing.T) {
	dir := t.TempDir()
	// No H1, frontmatter title wins.
	p1 := filepath.Join(dir, "a.md")
	c1 := "---\ntitle: From FM\ntype: Note\n---\n\nbody text\n"
	writeFile(t, p1, c1)
	i1, _ := os.Stat(p1)
	if e := parseMarkdownEntry(p1, c1, i1); e.Title != "From FM" {
		t.Fatalf("fm title = %q", e.Title)
	}
	// Neither H1 nor fm title: slugified filename.
	p2 := filepath.Join(dir, "my-cool-note.md")
	c2 := "just body\n"
	writeFile(t, p2, c2)
	i2, _ := os.Stat(p2)
	if e := parseMarkdownEntry(p2, c2, i2); e.Title != "My Cool Note" {
		t.Fatalf("slug title = %q", e.Title)
	}
}

func TestScanVaultAndSort(t *testing.T) {
	root := t.TempDir()
	writeFile(t, filepath.Join(root, "a.md"), "# A\n\nalpha\n")
	writeFile(t, filepath.Join(root, "sub", "b.md"), "# B\n\nbeta\n")
	writeFile(t, filepath.Join(root, ".hidden", "secret.md"), "# secret\n")
	writeFile(t, filepath.Join(root, ".gitignore"), "x\n")
	writeFile(t, filepath.Join(root, "config.yml"), "name: My Config\n")
	// Force deterministic mtimes: a.md newer than b.md.
	now := time.Now()
	os.Chtimes(filepath.Join(root, "a.md"), now, now)
	old := now.Add(-time.Hour)
	os.Chtimes(filepath.Join(root, "sub", "b.md"), old, old)

	entries, err := scanVault(root)
	if err != nil {
		t.Fatal(err)
	}
	// a.md + sub/b.md + config.yml; .gitignore and .hidden excluded.
	if len(entries) != 3 {
		t.Fatalf("got %d entries: %+v", len(entries), entries)
	}
	for _, e := range entries {
		if strings.Contains(e.Path, ".hidden") || strings.HasSuffix(e.Filename, ".gitignore") {
			t.Fatalf("hidden file leaked: %s", e.Path)
		}
	}
	// Newest first: a.md before b.md.
	var order []string
	for _, e := range entries {
		order = append(order, e.Filename)
	}
	ia, ib := indexOf(order, "a.md"), indexOf(order, "b.md")
	if ia < 0 || ib < 0 || ia > ib {
		t.Fatalf("sort order wrong: %v", order)
	}
	// Non-md classified + titled.
	for _, e := range entries {
		if e.Filename == "config.yml" {
			if e.FileKind != "text" || e.Title != "My Config" {
				t.Fatalf("config.yml entry = kind %q title %q", e.FileKind, e.Title)
			}
		}
	}
}

func indexOf(list []string, v string) int {
	for i, x := range list {
		if x == v {
			return i
		}
	}
	return -1
}

func TestBuildFolderTreeExcludesTypeAndHidden(t *testing.T) {
	root := t.TempDir()
	for _, d := range []string{"areas", "areas/health", "projects", "type", ".git"} {
		os.MkdirAll(filepath.Join(root, d), 0o755)
	}
	nodes, err := buildFolderTree(root)
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, n := range nodes {
		names = append(names, n.Name)
	}
	if strings.Join(names, ",") != "areas,projects" {
		t.Fatalf("top folders = %v", names)
	}
	for _, n := range nodes {
		if n.Name == "areas" {
			if n.Path != "areas" {
				t.Fatalf("areas path = %q", n.Path)
			}
			if len(n.Children) != 1 || n.Children[0].Path != "areas/health" {
				t.Fatalf("areas children = %+v", n.Children)
			}
		}
	}
}

func TestGetNoteContentAndBoundary(t *testing.T) {
	vault := t.TempDir()
	note := filepath.Join(vault, "n.md")
	writeFile(t, note, "hello world")
	cfg := t.TempDir()
	svc := Vaults{ConfigDir: cfg}
	// No active vault: read allowed.
	got, err := svc.GetNoteContent(note, "")
	if err != nil || got != "hello world" {
		t.Fatalf("content=%q err=%v", got, err)
	}
	// Set active vault to a different dir: read rejected.
	if err := svc.SaveVaultList(VaultList{ActiveVault: ptr(cfg)}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.GetNoteContent(note, ""); err == nil {
		t.Fatal("expected boundary rejection")
	}
	// Missing file errors.
	if _, err := (Vaults{ConfigDir: cfg}).GetNoteContent(filepath.Join(vault, "nope.md"), ""); err == nil {
		t.Fatal("expected missing-file error")
	}
}

func TestVaultCacheRoundTrip(t *testing.T) {
	t.Setenv("LAPUTA_CACHE_DIR", t.TempDir())
	vault := t.TempDir()
	writeFile(t, filepath.Join(vault, "n.md"), "# Hello\n\nbody\n")
	svc := Vaults{ConfigDir: t.TempDir()}
	if _, err := svc.ListVault(vault); err != nil {
		t.Fatal(err)
	}
	snap, err := svc.ReadVaultSnapshot(vault)
	if err != nil {
		t.Fatal(err)
	}
	if snap == nil || len(*snap) != 1 || (*snap)[0].Title != "Hello" {
		t.Fatalf("snapshot = %+v", snap)
	}
	// Unknown vault -> nil snapshot.
	if s, _ := svc.ReadVaultSnapshot(t.TempDir()); s != nil {
		t.Fatalf("expected nil snapshot for uncached vault, got %+v", s)
	}
}

func TestScanDemoVaultSanity(t *testing.T) {
	vault := filepath.Join("..", "demo-vault-v2")
	if info, err := os.Stat(vault); err != nil || !info.IsDir() {
		t.Skip("demo-vault-v2 not present")
	}
	entries, err := scanVault(vault)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) < 20 {
		t.Fatalf("expected many entries, got %d", len(entries))
	}
	var projects int
	for _, e := range entries {
		if e.IsA != nil && *e.IsA == "Project" {
			projects++
		}
		if e.Filename == "24q4-laputa-start.md" {
			if e.Title != "Start Laputa App Project" {
				t.Fatalf("title = %q", e.Title)
			}
			if len(e.BelongsTo) != 1 || e.BelongsTo[0] != "[[24q4]]" {
				t.Fatalf("belongsTo = %v", e.BelongsTo)
			}
			if e.Status == nil || *e.Status != "Done" {
				t.Fatalf("status = %v", e.Status)
			}
			if e.WordCount <= 0 || e.Snippet == "" {
				t.Fatalf("wordCount=%d snippet=%q", e.WordCount, e.Snippet)
			}
		}
	}
	if projects == 0 {
		t.Fatal("expected at least one Project entry")
	}
	t.Logf("scanned %d entries, %d projects", len(entries), projects)
}
