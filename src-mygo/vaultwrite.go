package main

import (
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// NoteDraft is the write payload: path + full content.
type NoteDraft struct {
	Path    string `json:"path"`
	Content string `json:"content"`
}

// saveRetryDelays mirrors the Rust SAVE_RETRY_DELAYS_MS: transient Windows
// sharing-violation errors (antivirus/indexer) are retried with backoff.
var saveRetryDelays = []time.Duration{25 * time.Millisecond, 50 * time.Millisecond, 100 * time.Millisecond, 200 * time.Millisecond}

func isRetryableSaveError(err error) bool {
	// Sharing violation (32) and lock violation (33) are the classic transient
	// Windows save errors; access-denied on a just-replaced file is too.
	var pathErr *os.PathError
	if errors.As(err, &pathErr) {
		return pathErr.Err != nil
	}
	return false
}

func writeWithRetry(writeOnce func() error) error {
	var lastErr error
	for _, delay := range saveRetryDelays {
		if err := writeOnce(); err == nil {
			return nil
		} else {
			lastErr = err
			if !isRetryableSaveError(err) {
				return err
			}
		}
		time.Sleep(delay)
	}
	if err := writeOnce(); err != nil {
		return err
	}
	return lastErr
}

// validateSavePath mirrors the Rust check: parent exists, file not read-only.
func validateSavePath(file string) error {
	parent := filepath.Dir(file)
	if parent != "" {
		if info, err := os.Stat(parent); err != nil || !info.IsDir() {
			return errors.New("Parent directory does not exist: " + parent)
		}
	}
	if info, err := os.Stat(file); err == nil {
		if info.Mode().Perm()&0o200 == 0 {
			return errors.New("File is read-only: " + file)
		}
	}
	return nil
}

// SaveNoteContent writes content to a note file, creating parent directories
// and retrying transient save errors. The write is atomic: content is staged
// to a temp file in the same directory and renamed over the target.
func (v Vaults) SaveNoteContent(draft NoteDraft, vaultPath string) error {
	target := expandTilde(draft.Path)
	root := expandTilde(strings.TrimSpace(vaultPath))
	if root != "" && !pathWithinDir(root, target) {
		return errors.New("Path must stay inside the active vault")
	}
	parent := filepath.Dir(target)
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return errors.New("Failed to create directory: " + parent)
	}
	if err := validateSavePath(target); err != nil {
		return err
	}
	return writeWithRetry(func() error {
		tmp, err := os.CreateTemp(parent, ".tolaria-save-*")
		if err != nil {
			return err
		}
		tmpName := tmp.Name()
		defer os.Remove(tmpName)
		if _, err := tmp.WriteString(draft.Content); err != nil {
			tmp.Close()
			return err
		}
		if err := tmp.Close(); err != nil {
			return err
		}
		if err := os.Rename(tmpName, target); err != nil {
			return err
		}
		return nil
	})
}

// CreateNoteContent creates a new note file exclusively; an existing file is a
// "File already exists" error the frontend turns into a write conflict.
func (v Vaults) CreateNoteContent(draft NoteDraft, vaultPath string) error {
	target := expandTilde(draft.Path)
	root := expandTilde(strings.TrimSpace(vaultPath))
	if root != "" && !pathWithinDir(root, target) {
		return errors.New("Path must stay inside the active vault")
	}
	parent := filepath.Dir(target)
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return errors.New("Failed to create directory: " + parent)
	}
	if err := validateSavePath(target); err != nil {
		return err
	}
	file, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		if os.IsExist(err) {
			return errors.New("File already exists: " + draft.Path)
		}
		return err
	}
	defer file.Close()
	if _, err := file.WriteString(draft.Content); err != nil {
		return err
	}
	return file.Sync()
}

// BatchDeleteNotes permanently deletes note files, returning the deleted paths.
// Missing or failing files are skipped (not errors), matching the Rust command.
func (v Vaults) BatchDeleteNotes(paths []string) ([]string, error) {
	deleted := make([]string, 0, len(paths))
	for _, raw := range paths {
		path := expandTilde(raw)
		info, err := os.Stat(path)
		if err != nil || info.IsDir() {
			continue
		}
		if err := os.Remove(path); err == nil {
			deleted = append(deleted, raw)
		}
	}
	return deleted, nil
}

// CreateVaultFolder creates a folder (validating its name) inside the vault.
func (v Vaults) CreateVaultFolder(vaultPath string, folderName string, parentPath string) (string, error) {
	root := expandTilde(vaultPath)
	name, err := validatePortableNameSegment(folderName, "Invalid folder name")
	if err != nil {
		return "", err
	}
	rel := name
	if parent := strings.TrimSpace(parentPath); parent != "" {
		if !isRelativeFolderPath(parent) {
			return "", errors.New("Folder path must be relative to the vault root")
		}
		rel = filepath.Join(parent, name)
	}
	target := filepath.Join(root, rel)
	if _, err := os.Stat(target); err == nil {
		return "", errors.New("Folder '" + name + "' already exists")
	}
	if err := os.MkdirAll(target, 0o755); err != nil {
		return "", errors.New("Failed to create folder: " + err.Error())
	}
	return name, nil
}

func isRelativeFolderPath(path string) bool {
	cleaned := filepath.ToSlash(filepath.Clean(path))
	if filepath.IsAbs(path) || strings.HasPrefix(cleaned, "../") || cleaned == ".." {
		return false
	}
	return true
}

// SaveImage stores a base64-encoded attachment under <vault>/attachments with
// a timestamp-unique filename, returning the saved path.
func (v Vaults) SaveImage(vaultPath string, filename string, data string) (string, error) {
	root := expandTilde(vaultPath)
	attachmentsDir := filepath.Join(root, "attachments")
	if err := os.MkdirAll(attachmentsDir, 0o755); err != nil {
		return "", errors.New("Failed to create attachments directory: " + err.Error())
	}
	bytes, err := base64.StdEncoding.DecodeString(data)
	if err != nil {
		return "", errors.New("Invalid base64 data: " + err.Error())
	}
	target := filepath.Join(attachmentsDir, sanitizeAttachmentName(time.Now().UnixMilli(), filename))
	if err := os.WriteFile(target, bytes, 0o644); err != nil {
		return "", errors.New("Failed to write image: " + err.Error())
	}
	return target, nil
}

func sanitizeAttachmentName(ts int64, filename string) string {
	var b strings.Builder
	for _, r := range filename {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9',
			r == '.', r == '-', r == '_', isAlphanumericRune(r):
			b.WriteRune(r)
		default:
			b.WriteRune('_')
		}
	}
	return itoa(ts) + "-" + b.String()
}

func isAlphanumericRune(r rune) bool {
	// Unicode letters/digits are preserved in attachment names.
	return r > 127 && (isLetter(r) || isDigit(r))
}

func isLetter(r rune) bool {
	return (r >= 0x00C0 && r <= 0x24F) || // Latin extended
		(r >= 0x0370 && r <= 0x03FF) || (r >= 0x0400 && r <= 0x04FF) || // Greek, Cyrillic
		(r >= 0x4E00 && r <= 0x9FFF) || (r >= 0x3040 && r <= 0x30FF) || (r >= 0xAC00 && r <= 0xD7AF)
}

func isDigit(r rune) bool {
	return r >= '0' && r <= '9'
}

func itoa(n int64) string {
	if n == 0 {
		return "0"
	}
	neg := n < 0
	if neg {
		n = -n
	}
	var buf [24]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}
