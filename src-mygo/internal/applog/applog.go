package applog

import (
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const retention = 14 * 24 * time.Hour

var active *dailyWriter

type dailyWriter struct {
	mu   sync.Mutex
	dir  string
	day  string
	file *os.File
}

func (w *dailyWriter) Write(p []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	day := time.Now().Format("2006-01-02")
	if w.file == nil || w.day != day {
		if err := w.open(day); err != nil {
			return 0, err
		}
	}
	return w.file.Write(p)
}

func (w *dailyWriter) open(day string) error {
	if w.file != nil {
		_ = w.file.Close()
		w.file = nil
	}
	if err := os.MkdirAll(w.dir, 0o755); err != nil {
		return err
	}
	file, err := os.OpenFile(filepath.Join(w.dir, "tolaria-"+day+".log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	w.file = file
	w.day = day
	return nil
}

func (w *dailyWriter) Close() error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.file == nil {
		return nil
	}
	err := w.file.Close()
	w.file = nil
	return err
}

func Init(logDir string) error {
	writer := &dailyWriter{dir: logDir}
	log.SetOutput(io.MultiWriter(writer, os.Stderr))
	log.SetFlags(log.LstdFlags | log.Lmicroseconds)
	active = writer
	cleanupOld(logDir)
	return nil
}

func Close() error {
	if active == nil {
		return nil
	}
	err := active.Close()
	active = nil
	return err
}

func Info(format string, args ...any)  { log.Printf("[INFO] "+format, args...) }
func Warn(format string, args ...any)  { log.Printf("[WARN] "+format, args...) }
func Error(format string, args ...any) { log.Printf("[ERROR] "+format, args...) }

func cleanupOld(dir string) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	cutoff := time.Now().Add(-retention)
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasPrefix(name, "tolaria-") || !strings.HasSuffix(name, ".log") {
			continue
		}
		info, err := entry.Info()
		if err != nil || info.ModTime().After(cutoff) {
			continue
		}
		_ = os.Remove(filepath.Join(dir, name))
	}
}

func LogPath(logDir string) string {
	return filepath.Join(logDir, fmt.Sprintf("tolaria-%s.log", time.Now().Format("2006-01-02")))
}
