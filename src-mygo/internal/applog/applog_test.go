package applog

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestDailyWriterCreatesLog(t *testing.T) {
	dir := t.TempDir()
	writer := &dailyWriter{dir: dir}
	if _, err := writer.Write([]byte("first line\n")); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(LogPath(dir))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(data), "first line") {
		t.Fatalf("log = %q", data)
	}
}

func TestCleanupOldRemovesExpiredLog(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "tolaria-2020-01-01.log")
	fresh := filepath.Join(dir, "tolaria-current.log")
	if err := os.WriteFile(old, []byte("old"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fresh, []byte("fresh"), 0o644); err != nil {
		t.Fatal(err)
	}
	oldTime := time.Now().Add(-30 * 24 * time.Hour)
	if err := os.Chtimes(old, oldTime, oldTime); err != nil {
		t.Fatal(err)
	}
	cleanupOld(dir)
	if _, err := os.Stat(old); !os.IsNotExist(err) {
		t.Fatal("expired log not removed")
	}
	if _, err := os.Stat(fresh); err != nil {
		t.Fatal("fresh log removed")
	}
}
