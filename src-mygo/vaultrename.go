package main

import (
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode"
)

// ---- portable name segment rules (vault/filename_rules.rs) ----------------

var windowsReservedNames = map[string]bool{
	"CON": true, "PRN": true, "AUX": true, "NUL": true,
	"COM1": true, "COM2": true, "COM3": true, "COM4": true, "COM5": true,
	"COM6": true, "COM7": true, "COM8": true, "COM9": true,
	"LPT1": true, "LPT2": true, "LPT3": true, "LPT4": true, "LPT5": true,
	"LPT6": true, "LPT7": true, "LPT8": true, "LPT9": true,
}

// validatePortableNameSegment rejects names the Rust rules reject: empty,
// "."/"..", trailing dot/space, control or reserved chars, Windows device names.
func validatePortableNameSegment(value, message string) (string, error) {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" || trimmed == "." || trimmed == ".." {
		return "", errors.New(message)
	}
	if strings.HasSuffix(trimmed, ".") || strings.HasSuffix(trimmed, " ") {
		return "", errors.New(message)
	}
	for _, r := range trimmed {
		if unicode.IsControl(r) || strings.ContainsRune(`<>:"/\|?*`, r) {
			return "", errors.New(message)
		}
	}
	base := trimmed
	if idx := strings.Index(base, "."); idx > 0 {
		base = base[:idx]
	} else if idx == 0 {
		base = ""
	}
	if base != "" && windowsReservedNames[strings.ToUpper(base)] {
		return "", errors.New(message)
	}
	return trimmed, nil
}

// titleToSlug converts a title to a filename slug: lowercase, non-alphanumeric
// runs collapse to single hyphens, Unicode letters/digits preserved.
func titleToSlug(title string) string {
	var b strings.Builder
	prevDash := false
	for _, r := range strings.ToLower(title) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			prevDash = false
		} else if !prevDash {
			b.WriteRune('-')
			prevDash = true
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		return "untitled"
	}
	return slug
}

// ---- rename result ---------------------------------------------------------

// RenameResult mirrors the Rust rename::RenameResult.
type RenameResult struct {
	NewPath       string `json:"new_path"`
	UpdatedFiles  int    `json:"updated_files"`
	FailedUpdates int    `json:"failed_updates"`
}

// FolderRenameResult mirrors vault::folders::FolderRenameResult.
type FolderRenameResult struct {
	OldPath string `json:"old_path"`
	NewPath string `json:"new_path"`
}

// vaultRelativeMarkdownStem strips the vault prefix and .md suffix.
func vaultRelativeMarkdownStem(path, vaultRoot string) string {
	rel, err := filepath.Rel(vaultRoot, path)
	if err != nil || strings.HasPrefix(rel, "..") {
		rel = filepath.Base(path)
	}
	rel = filepath.ToSlash(rel)
	return strings.TrimSuffix(rel, ".md")
}

// buildWikilinkPattern builds a regexp matching [[target]] or [[target|alias]]
// for any of the targets.
func buildWikilinkPattern(targets []string) *regexp.Regexp {
	var escaped []string
	seen := map[string]bool{}
	for _, t := range targets {
		t = strings.TrimSpace(t)
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		escaped = append(escaped, regexp.QuoteMeta(t))
	}
	if len(escaped) == 0 {
		return nil
	}
	return regexp.MustCompile(`\[\[(?:` + strings.Join(escaped, "|") + `)(\|[^\]]*?)?\]\]`)
}

// replaceWikilinksInContent rewrites [[old…]] -> [[new…]] keeping aliases.
func replaceWikilinksInContent(content string, re *regexp.Regexp, newTarget string) (string, bool) {
	if re == nil || !re.MatchString(content) {
		return content, false
	}
	replaced := re.ReplaceAllStringFunc(content, func(match string) string {
		if idx := strings.Index(match, "|"); idx >= 0 {
			return "[[" + newTarget + match[idx:]
		}
		return "[[" + newTarget + "]]"
	})
	return replaced, replaced != content
}

// updateNoteTitleInContent sets/creates the `title` frontmatter field.
func updateNoteTitleInContent(content, newTitle string) string {
	doc := splitFrontmatter(content)
	if _, ok := doc.Fields["title"]; ok {
		// Replace the existing title line's value.
		lines := strings.Split(strings.ReplaceAll(strings.TrimPrefix(content, "\ufeff"), "\r\n", "\n"), "\n")
		replaced := false
		for i, line := range lines {
			trimmed := strings.TrimSpace(line)
			if strings.HasPrefix(trimmed, "title:") {
				lines[i] = "title: " + escapeYAMLScalar(newTitle)
				replaced = true
				break
			}
		}
		if replaced {
			return strings.Join(lines, "\n")
		}
	}
	// Insert into existing frontmatter block or create one.
	if len(doc.Fields) > 0 && strings.HasPrefix(strings.TrimSpace(firstLine(content)), "---") {
		lines := strings.Split(strings.ReplaceAll(strings.TrimPrefix(content, "\ufeff"), "\r\n", "\n"), "\n")
		rest := append([]string{"title: " + escapeYAMLScalar(newTitle)}, lines[1:]...)
		return strings.Join(rest, "\n")
	}
	return "---\ntitle: " + escapeYAMLScalar(newTitle) + "\n---\n\n" + content
}

func escapeYAMLScalar(s string) string {
	if s == "" || strings.ContainsAny(s, ":#{}[]&*!|>'\"%@`") || strings.HasPrefix(s, " ") || strings.HasSuffix(s, " ") {
		return "\"" + strings.ReplaceAll(s, "\"", "\\\"") + "\""
	}
	return s
}

func firstLine(s string) string {
	if idx := strings.IndexByte(s, '\n'); idx >= 0 {
		return s[:idx]
	}
	return s
}

// extractFrontmatterTitle returns the frontmatter title if present.
func extractFrontmatterTitle(content string) (string, bool) {
	doc := splitFrontmatter(content)
	if t, ok := doc.Fields["title"].(string); ok && strings.TrimSpace(t) != "" {
		return t, true
	}
	return "", false
}

type wikilinkSummary struct {
	updated int
	failed  int
}

// updateWikilinksInVault rewrites references across all vault markdown files.
func updateWikilinksInVault(vaultRoot string, oldTargets []string, newTarget, excludePath string) wikilinkSummary {
	re := buildWikilinkPattern(oldTargets)
	if re == nil {
		return wikilinkSummary{}
	}
	var summary wikilinkSummary
	_ = filepath.WalkDir(vaultRoot, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if path != vaultRoot && strings.HasPrefix(d.Name(), ".") {
				return filepath.SkipDir
			}
			return nil
		}
		if filepath.Ext(d.Name()) != ".md" || path == excludePath {
			return nil
		}
		data, readErr := os.ReadFile(path)
		if readErr != nil {
			summary.failed++
			return nil
		}
		content := string(data)
		replaced, changed := replaceWikilinksInContent(content, re, newTarget)
		if !changed {
			return nil
		}
		if writeErr := os.WriteFile(path, []byte(replaced), 0o644); writeErr != nil {
			summary.failed++
			return nil
		}
		summary.updated++
		return nil
	})
	return summary
}

// collectLegacyWikilinkTargets deduplicates the old title, path stem, and
// filename stem as link targets to rewrite.
func collectLegacyWikilinkTargets(oldTitle, oldPathStem string) []string {
	filenameStem := oldPathStem
	if idx := strings.LastIndex(oldPathStem, "/"); idx >= 0 {
		filenameStem = oldPathStem[idx+1:]
	}
	seen := map[string]bool{}
	var out []string
	for _, t := range []string{oldTitle, oldPathStem, filenameStem} {
		t = strings.TrimSpace(t)
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		out = append(out, t)
	}
	return out
}

func unchangedRenameResult(path string) RenameResult {
	return RenameResult{NewPath: path, UpdatedFiles: 0, FailedUpdates: 0}
}

// RenameNote renames by title: updates frontmatter title, renames the file to
// <slug>.md, and rewrites wikilinks referencing the old targets.
func (v Vaults) RenameNote(vaultPath string, oldPath string, newTitle string, oldTitleHint string) (RenameResult, error) {
	vault := expandTilde(vaultPath)
	oldFile := expandTilde(oldPath)

	if _, err := os.Stat(oldFile); err != nil {
		return RenameResult{}, errors.New("File does not exist: " + oldPath)
	}
	trimmedTitle := strings.TrimSpace(newTitle)
	if trimmedTitle == "" {
		return RenameResult{}, errors.New("New title cannot be empty")
	}

	data, err := os.ReadFile(oldFile)
	if err != nil {
		return RenameResult{}, errors.New("Failed to read " + oldPath)
	}
	content := string(data)
	filename := filepath.Base(oldFile)

	loadedTitle := ""
	if hint := strings.TrimSpace(oldTitleHint); hint != "" {
		loadedTitle = hint
	} else if fmTitle, ok := extractFrontmatterTitle(content); ok {
		loadedTitle = fmTitle
	} else {
		loadedTitle = deriveMarkdownTitle(content, filename)
	}

	expectedFilename := titleToSlug(trimmedTitle) + ".md"
	titleUnchanged := loadedTitle == trimmedTitle
	filenameMatches := filename == expectedFilename

	if titleUnchanged && filenameMatches {
		return unchangedRenameResult(oldFile), nil
	}

	updatedContent := content
	if !titleUnchanged {
		updatedContent = updateNoteTitleInContent(content, trimmedTitle)
	}

	if filenameMatches {
		// Only the content's title changed; write in place.
		if err := os.WriteFile(oldFile, []byte(updatedContent), 0o644); err != nil {
			return RenameResult{}, errors.New("Failed to write " + oldFile)
		}
		return unchangedRenameResult(oldFile), nil
	}

	parent := filepath.Dir(oldFile)
	newFile := filepath.Join(parent, expectedFilename)
	if _, err := os.Stat(newFile); err == nil {
		return RenameResult{}, errors.New("A note with that name already exists")
	}
	if err := os.WriteFile(newFile, []byte(updatedContent), 0o644); err != nil {
		return RenameResult{}, errors.New("Failed to write " + newFile)
	}
	if err := os.Remove(oldFile); err != nil {
		os.Remove(newFile)
		return RenameResult{}, errors.New("Failed to remove " + oldFile)
	}

	oldStem := vaultRelativeMarkdownStem(oldFile, vault)
	oldTargets := collectLegacyWikilinkTargets(loadedTitle, oldStem)
	newStem := vaultRelativeMarkdownStem(newFile, vault)
	summary := updateWikilinksInVault(vault, oldTargets, newStem, newFile)
	return RenameResult{NewPath: newFile, UpdatedFiles: summary.updated, FailedUpdates: summary.failed}, nil
}

// RenameNoteFilename renames only the file stem, keeping the content intact.
func (v Vaults) RenameNoteFilename(vaultPath string, oldPath string, newFilenameStem string) (RenameResult, error) {
	vault := expandTilde(vaultPath)
	oldFile := expandTilde(oldPath)

	if _, err := os.Stat(oldFile); err != nil {
		return RenameResult{}, errors.New("File does not exist: " + oldPath)
	}
	trimmed := strings.TrimSpace(newFilenameStem)
	trimmed = strings.TrimSuffix(trimmed, ".md")
	stem, err := validatePortableNameSegment(trimmed, "Invalid filename")
	if err != nil {
		return RenameResult{}, err
	}

	filename := filepath.Base(oldFile)
	newFilename := stem + ".md"
	if filename == newFilename {
		return unchangedRenameResult(oldFile), nil
	}

	data, err := os.ReadFile(oldFile)
	if err != nil {
		return RenameResult{}, errors.New("Failed to read " + oldPath)
	}
	content := string(data)
	oldTitle := deriveMarkdownTitle(content, filename)

	parent := filepath.Dir(oldFile)
	newFile := filepath.Join(parent, newFilename)
	if _, err := os.Stat(newFile); err == nil {
		return RenameResult{}, errors.New("A note with that name already exists")
	}
	if err := os.WriteFile(newFile, data, 0o644); err != nil {
		return RenameResult{}, errors.New("Failed to write " + newFile)
	}
	if err := os.Remove(oldFile); err != nil {
		os.Remove(newFile)
		return RenameResult{}, errors.New("Failed to remove " + oldFile)
	}

	oldStem := vaultRelativeMarkdownStem(oldFile, vault)
	oldTargets := collectLegacyWikilinkTargets(oldTitle, oldStem)
	newStem := vaultRelativeMarkdownStem(newFile, vault)
	summary := updateWikilinksInVault(vault, oldTargets, newStem, newFile)
	return RenameResult{NewPath: newFile, UpdatedFiles: summary.updated, FailedUpdates: summary.failed}, nil
}

// MoveNoteToFolder moves a note into another folder (vault-relative, "" = root),
// keeping its filename, and rewrites wikilinks to the new path stem.
func (v Vaults) MoveNoteToFolder(vaultPath string, oldPath string, destinationFolderPath string) (RenameResult, error) {
	vault := expandTilde(vaultPath)
	oldFile := expandTilde(oldPath)
	dest := destinationFolderPath
	if dest == "" {
		dest = vault
	} else {
		if !isRelativeFolderPath(dest) {
			return RenameResult{}, errors.New("Folder path must be relative to the vault root")
		}
		dest = filepath.Join(vault, filepath.FromSlash(dest))
	}

	if _, err := os.Stat(oldFile); err != nil {
		return RenameResult{}, errors.New("File does not exist: " + oldPath)
	}
	info, err := os.Stat(dest)
	if err != nil {
		return RenameResult{}, errors.New("Folder does not exist: " + destinationFolderPath)
	}
	if !info.IsDir() {
		return RenameResult{}, errors.New("Folder is not a directory: " + destinationFolderPath)
	}

	filename := filepath.Base(oldFile)
	newFile := filepath.Join(dest, filename)
	if filepath.Clean(newFile) == filepath.Clean(oldFile) {
		return unchangedRenameResult(oldFile), nil
	}
	if _, err := os.Stat(newFile); err == nil {
		return RenameResult{}, errors.New("A note with that name already exists")
	}

	data, readErr := os.ReadFile(oldFile)
	if readErr != nil {
		return RenameResult{}, errors.New("Failed to read " + oldPath)
	}
	content := string(data)
	oldTitle := deriveMarkdownTitle(content, filename)

	if err := os.WriteFile(newFile, data, 0o644); err != nil {
		return RenameResult{}, errors.New("Failed to write " + newFile)
	}
	if err := os.Remove(oldFile); err != nil {
		os.Remove(newFile)
		return RenameResult{}, errors.New("Failed to remove " + oldFile)
	}

	oldStem := vaultRelativeMarkdownStem(oldFile, vault)
	oldTargets := collectLegacyWikilinkTargets(oldTitle, oldStem)
	newStem := vaultRelativeMarkdownStem(newFile, vault)
	summary := updateWikilinksInVault(vault, oldTargets, newStem, newFile)
	return RenameResult{NewPath: newFile, UpdatedFiles: summary.updated, FailedUpdates: summary.failed}, nil
}

// RenameVaultFolder renames a folder in place, returning old/new relative paths.
func (v Vaults) RenameVaultFolder(vaultPath string, folderPath string, newName string) (FolderRenameResult, error) {
	vault := expandTilde(vaultPath)
	rel, err := relativeFolderPath(folderPath)
	if err != nil {
		return FolderRenameResult{}, err
	}
	name, err := validatePortableNameSegment(newName, "Invalid folder name")
	if err != nil {
		return FolderRenameResult{}, err
	}
	source := filepath.Join(vault, rel)
	info, err := os.Stat(source)
	if err != nil {
		return FolderRenameResult{}, errors.New("Folder does not exist: " + folderPath)
	}
	if !info.IsDir() {
		return FolderRenameResult{}, errors.New("Not a folder: " + folderPath)
	}
	currentName := filepath.Base(source)
	relDisplay := filepath.ToSlash(rel)

	if currentName == name {
		return FolderRenameResult{OldPath: relDisplay, NewPath: relDisplay}, nil
	}
	destRel := filepath.Join(filepath.Dir(rel), name)
	dest := filepath.Join(vault, destRel)
	if _, err := os.Stat(dest); err == nil {
		return FolderRenameResult{}, errors.New("Folder '" + filepath.ToSlash(destRel) + "' already exists")
	}
	if err := os.Rename(source, dest); err != nil {
		return FolderRenameResult{}, errors.New("Failed to rename folder: " + err.Error())
	}
	return FolderRenameResult{OldPath: relDisplay, NewPath: filepath.ToSlash(destRel)}, nil
}

// DeleteVaultFolder deletes a folder and all its contents.
func (v Vaults) DeleteVaultFolder(vaultPath string, folderPath string) (string, error) {
	vault := expandTilde(vaultPath)
	rel, err := relativeFolderPath(folderPath)
	if err != nil {
		return "", err
	}
	target := filepath.Join(vault, rel)
	info, err := os.Stat(target)
	if err != nil {
		return "", errors.New("Folder does not exist: " + folderPath)
	}
	if !info.IsDir() {
		return "", errors.New("Not a folder: " + folderPath)
	}
	if err := os.RemoveAll(target); err != nil {
		return "", errors.New("Failed to delete folder: " + err.Error())
	}
	return filepath.ToSlash(rel), nil
}

func relativeFolderPath(folderPath string) (string, error) {
	trimmed := strings.TrimSpace(folderPath)
	if trimmed == "" {
		return "", errors.New("Folder path cannot be empty")
	}
	if filepath.IsAbs(trimmed) {
		return "", errors.New("Folder path must be relative to the vault root")
	}
	cleaned := filepath.Clean(trimmed)
	if cleaned == ".." || strings.HasPrefix(cleaned, ".."+string(filepath.Separator)) {
		return "", errors.New("Folder path cannot escape the vault root")
	}
	return cleaned, nil
}

// ReloadVaultEntry re-reads one entry from disk (after a write/rename).
func (v Vaults) ReloadVaultEntry(path string, vaultPath string) (VaultEntry, error) {
	target := expandTilde(path)
	root := expandTilde(strings.TrimSpace(vaultPath))
	if root == "" {
		active, err := v.activeVaultRoot()
		if err != nil {
			return VaultEntry{}, err
		}
		root = active
	}
	if root != "" && !pathWithinDir(root, target) {
		return VaultEntry{}, errors.New("Path must stay inside the active vault")
	}
	info, err := os.Stat(target)
	if err != nil {
		return VaultEntry{}, errors.New("File does not exist: " + target)
	}
	if info.IsDir() {
		return VaultEntry{}, errors.New("Path is not a file: " + target)
	}
	data, err := os.ReadFile(target)
	if err != nil {
		return VaultEntry{}, err
	}
	ext := strings.ToLower(filepath.Ext(target))
	if ext == ".md" || ext == ".markdown" {
		return parseMarkdownEntry(target, string(data), info), nil
	}
	return parseNonMDEntry(target, string(data), info), nil
}
