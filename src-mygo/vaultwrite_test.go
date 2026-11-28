package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSaveNoteContentAtomicAndBoundary(t *testing.T) {
	vault := t.TempDir()
	cfg := t.TempDir()
	svc := Vaults{ConfigDir: cfg}

	note := filepath.Join(vault, "sub", "n.md")
	if err := svc.SaveNoteContent(NoteDraft{Path: note, Content: "# Hi\n\nbody"}, ""); err != nil {
		t.Fatal(err)
	}
	got, _ := os.ReadFile(note)
	if string(got) != "# Hi\n\nbody" {
		t.Fatalf("content = %q", got)
	}
	// Overwrite in place.
	if err := svc.SaveNoteContent(NoteDraft{Path: note, Content: "# Hi v2"}, ""); err != nil {
		t.Fatal(err)
	}
	got, _ = os.ReadFile(note)
	if string(got) != "# Hi v2" {
		t.Fatalf("overwrite = %q", got)
	}
	// No temp files left behind.
	entries, _ := os.ReadDir(filepath.Dir(note))
	if len(entries) != 1 {
		t.Fatalf("leftover temp files: %v", entries)
	}
	// Boundary: outside vault rejected when vaultPath given.
	if err := svc.SaveNoteContent(NoteDraft{Path: filepath.Join(cfg, "x.md"), Content: "x"}, vault); err == nil {
		t.Fatal("expected boundary rejection")
	}
}

func TestCreateNoteContentExclusive(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	note := filepath.Join(vault, "new.md")

	if err := svc.CreateNoteContent(NoteDraft{Path: note, Content: "first"}, ""); err != nil {
		t.Fatal(err)
	}
	err := svc.CreateNoteContent(NoteDraft{Path: note, Content: "second"}, "")
	if err == nil || !strings.Contains(err.Error(), "already exists") {
		t.Fatalf("expected already-exists error, got %v", err)
	}
	// Content untouched.
	got, _ := os.ReadFile(note)
	if string(got) != "first" {
		t.Fatalf("content = %q", got)
	}
}

func TestBatchDeleteNotes(t *testing.T) {
	dir := t.TempDir()
	a := filepath.Join(dir, "a.md")
	b := filepath.Join(dir, "b.md")
	c := filepath.Join(dir, "missing.md")
	os.WriteFile(a, []byte("a"), 0o644)
	os.WriteFile(b, []byte("b"), 0o644)

	svc := Vaults{ConfigDir: t.TempDir()}
	deleted, err := svc.BatchDeleteNotes([]string{a, b, c})
	if err != nil {
		t.Fatal(err)
	}
	if len(deleted) != 2 {
		t.Fatalf("deleted = %v", deleted)
	}
	if _, err := os.Stat(a); !os.IsNotExist(err) {
		t.Fatal("a.md should be gone")
	}
}

func TestCreateVaultFolder(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}

	name, err := svc.CreateVaultFolder(vault, "Projects", "")
	if err != nil || name != "Projects" {
		t.Fatalf("name=%q err=%v", name, err)
	}
	if _, err := os.Stat(filepath.Join(vault, "Projects")); err != nil {
		t.Fatal("folder not created")
	}
	// Duplicate rejected.
	if _, err := svc.CreateVaultFolder(vault, "Projects", ""); err == nil {
		t.Fatal("expected duplicate error")
	}
	// Nested.
	if _, err := svc.CreateVaultFolder(vault, "Sub", "Projects"); err != nil {
		t.Fatal(err)
	}
	// Invalid name rejected.
	if _, err := svc.CreateVaultFolder(vault, "bad:name", ""); err == nil {
		t.Fatal("expected invalid name error")
	}
	// Reserved name rejected.
	if _, err := svc.CreateVaultFolder(vault, "CON", ""); err == nil {
		t.Fatal("expected reserved name error")
	}
}

func TestRenameNoteUpdatesFileTitleAndLinks(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}

	// Target note + referencing note.
	target := filepath.Join(vault, "old-title.md")
	os.WriteFile(target, []byte("---\ntype: Note\n---\n\n# Old Title\n\nSee [[other-note]].\n"), 0o644)
	referrer := filepath.Join(vault, "referrer.md")
	os.WriteFile(referrer, []byte("Links to [[old-title]] and [[Old Title|alias]].\n"), 0o644)

	res, err := svc.RenameNote(vault, target, "New Title", "")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(res.NewPath, "new-title.md") {
		t.Fatalf("newPath = %q", res.NewPath)
	}
	if _, err := os.Stat(target); !os.IsNotExist(err) {
		t.Fatal("old file should be gone")
	}
	data, _ := os.ReadFile(res.NewPath)
	content := string(data)
	if !strings.Contains(content, "title: New Title") {
		t.Fatalf("frontmatter title missing: %q", content)
	}
	if res.UpdatedFiles != 1 {
		t.Fatalf("updatedFiles = %d", res.UpdatedFiles)
	}
	// Referrer links rewritten to the new path stem, alias kept.
	refData, _ := os.ReadFile(referrer)
	ref := string(refData)
	if !strings.Contains(ref, "[[new-title]]") {
		t.Fatalf("plain link not rewritten: %q", ref)
	}
	if !strings.Contains(ref, "[[new-title|alias]]") {
		t.Fatalf("aliased link not rewritten: %q", ref)
	}
}

func TestRenameNoteTitleOnlyKeepsFilename(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	// File already slug-correct but title differs -> content-only update.
	note := filepath.Join(vault, "my-note.md")
	os.WriteFile(note, []byte("---\ntitle: Old Name\n---\n\nbody\n"), 0o644)

	res, err := svc.RenameNote(vault, note, "My Note", "")
	if err != nil {
		t.Fatal(err)
	}
	if res.NewPath != note {
		t.Fatalf("path should be unchanged, got %q", res.NewPath)
	}
	data, _ := os.ReadFile(note)
	if !strings.Contains(string(data), "title: My Note") {
		t.Fatalf("title not updated: %q", data)
	}
}

func TestRenameNoteFilename(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	note := filepath.Join(vault, "old.md")
	os.WriteFile(note, []byte("body"), 0o644)

	res, err := svc.RenameNoteFilename(vault, note, "renamed")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(res.NewPath, "renamed.md") {
		t.Fatalf("newPath = %q", res.NewPath)
	}
	// Invalid stem rejected.
	if _, err := svc.RenameNoteFilename(vault, res.NewPath, "bad/name"); err == nil {
		t.Fatal("expected invalid stem error")
	}
}

func TestMoveNoteToFolder(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	os.MkdirAll(filepath.Join(vault, "dest"), 0o755)
	note := filepath.Join(vault, "note.md")
	os.WriteFile(note, []byte("# Note\n"), 0o644)

	res, err := svc.MoveNoteToFolder(vault, note, "dest")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(res.NewPath, filepath.Join("dest", "note.md")) {
		t.Fatalf("newPath = %q", res.NewPath)
	}
	if _, err := os.Stat(note); !os.IsNotExist(err) {
		t.Fatal("note should have moved")
	}
	// Escape attempt rejected.
	moved := res.NewPath
	if _, err := svc.MoveNoteToFolder(vault, moved, "../outside"); err == nil {
		t.Fatal("expected escape rejection")
	}
}

func TestRenameAndDeleteVaultFolder(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	os.MkdirAll(filepath.Join(vault, "inbox"), 0o755)
	os.WriteFile(filepath.Join(vault, "inbox", "n.md"), []byte("x"), 0o644)

	res, err := svc.RenameVaultFolder(vault, "inbox", "organized")
	if err != nil {
		t.Fatal(err)
	}
	if res.OldPath != "inbox" || res.NewPath != "organized" {
		t.Fatalf("rename result = %+v", res)
	}
	if _, err := os.Stat(filepath.Join(vault, "organized", "n.md")); err != nil {
		t.Fatal("note should have moved with the folder")
	}

	deleted, err := svc.DeleteVaultFolder(vault, "organized")
	if err != nil || deleted != "organized" {
		t.Fatalf("deleted=%q err=%v", deleted, err)
	}
	if _, err := os.Stat(filepath.Join(vault, "organized")); !os.IsNotExist(err) {
		t.Fatal("folder should be gone")
	}
	// Absolute path rejected.
	if _, err := svc.DeleteVaultFolder(vault, `C:\abs`); err == nil {
		t.Fatal("expected absolute path rejection")
	}
}

func TestSaveImage(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}

	path, err := svc.SaveImage(vault, "photo.png", "aGVsbG8=")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(filepath.ToSlash(path), "attachments/") {
		t.Fatalf("path = %q", path)
	}
	data, _ := os.ReadFile(path)
	if string(data) != "hello" {
		t.Fatalf("bytes = %q", data)
	}
	// Invalid base64 rejected.
	if _, err := svc.SaveImage(vault, "x.png", "!!!"); err == nil {
		t.Fatal("expected base64 error")
	}
}

func TestReloadVaultEntry(t *testing.T) {
	vault := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	note := filepath.Join(vault, "n.md")
	os.WriteFile(note, []byte("---\ntitle: T\n---\n\n# T\n\nwords here\n"), 0o644)

	entry, err := svc.ReloadVaultEntry(note, vault)
	if err != nil {
		t.Fatal(err)
	}
	if entry.Title != "T" || entry.Filename != "n.md" {
		t.Fatalf("entry = %+v", entry)
	}
	// Boundary.
	if _, err := svc.ReloadVaultEntry(filepath.Join(t.TempDir(), "other.md"), vault); err == nil {
		t.Fatal("expected boundary rejection")
	}
}

func TestTitleToSlug(t *testing.T) {
	cases := map[string]string{
		"Build Laputa App": "build-laputa-app",
		"  spaced -- out ": "spaced-out",
		"!!!":              "untitled",
		"日本語のノート":          "日本語のノート",
		"Note (draft) v2":  "note-draft-v2",
	}
	for in, want := range cases {
		if got := titleToSlug(in); got != want {
			t.Fatalf("titleToSlug(%q) = %q, want %q", in, got, want)
		}
	}
}
