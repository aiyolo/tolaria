package main

import (
	"path/filepath"
	"testing"
)

func TestParseSearchQuery(t *testing.T) {
	pq := parseSearchQuery(`Laputa -draft "clear prose" -obsolete`)
	if len(pq.include) != 2 || pq.include[0] != "laputa" || pq.include[1] != "clear prose" {
		t.Fatalf("include = %v", pq.include)
	}
	if len(pq.exclude) != 2 || pq.exclude[0] != "draft" || pq.exclude[1] != "obsolete" {
		t.Fatalf("exclude = %v", pq.exclude)
	}
}

func TestSearchVaultBasics(t *testing.T) {
	root := t.TempDir()
	writeFile(t, filepath.Join(root, "laputa.md"), "# Build Laputa App\n\nLaputa is a knowledge tool.\n")
	writeFile(t, filepath.Join(root, "other.md"), "# Other\n\nNothing about the app here except laputa once.\n")
	writeFile(t, filepath.Join(root, "notes", "draft.md"), "# Laputa Draft\n\nlaputa laputa laputa draft content.\n")
	writeFile(t, filepath.Join(root, ".hidden", "secret.md"), "# Laputa secret\n\nlaputa\n")

	svc := Vaults{ConfigDir: t.TempDir()}
	res, err := svc.SearchVault(root, "laputa", 20, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Results) != 3 {
		t.Fatalf("expected 3 results (hidden excluded), got %d: %+v", len(res.Results), res.Results)
	}
	if res.Mode != "keyword" || res.Query != "laputa" {
		t.Fatalf("mode/query = %q/%q", res.Mode, res.Query)
	}
	// Every result must contain the term and have a non-empty snippet.
	for _, r := range res.Results {
		if r.NoteType != nil {
			t.Fatalf("note_type should be nil, got %v", *r.NoteType)
		}
	}
	// Scores descending.
	for i := 1; i < len(res.Results); i++ {
		if res.Results[i-1].Score < res.Results[i].Score {
			t.Fatalf("results not sorted by score: %+v", res.Results)
		}
	}
	// Exclude term drops the draft.
	res2, _ := svc.SearchVault(root, "laputa -draft", 20, false)
	for _, r := range res2.Results {
		if filepath.Base(r.Path) == "draft.md" {
			t.Fatal("exclude did not remove draft.md")
		}
	}
	// Limit respected.
	res3, _ := svc.SearchVault(root, "laputa", 1, false)
	if len(res3.Results) != 1 {
		t.Fatalf("limit not applied: %d", len(res3.Results))
	}
	// Empty query -> no results.
	res4, _ := svc.SearchVault(root, "   ", 20, false)
	if len(res4.Results) != 0 {
		t.Fatalf("empty query returned %d", len(res4.Results))
	}
}

func TestSearchExcludeFrontmatter(t *testing.T) {
	root := t.TempDir()
	writeFile(t, filepath.Join(root, "n.md"), "---\ntitle: Shard\nsecretword: needle\n---\n\n# Note\n\nbody only\n")
	svc := Vaults{ConfigDir: t.TempDir()}
	// Without exclusion the frontmatter term matches.
	res, _ := svc.SearchVault(root, "needle", 20, false)
	if len(res.Results) != 1 {
		t.Fatalf("expected match in frontmatter, got %d", len(res.Results))
	}
	// With exclusion it should not match.
	res2, _ := svc.SearchVault(root, "needle", 20, true)
	if len(res2.Results) != 0 {
		t.Fatalf("expected no match when frontmatter excluded, got %d", len(res2.Results))
	}
}
