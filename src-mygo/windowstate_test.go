package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo"
)

func writeState(t *testing.T, dir string, doc string) string {
	t.Helper()
	path := filepath.Join(dir, "window-state.json")
	if err := os.WriteFile(path, []byte(doc), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestLoadLegacyPhysicalFrameScalesToLogical(t *testing.T) {
	dir := t.TempDir()
	writeState(t, dir, `{"main":{"x":384,"y":264,"width":1920,"height":1320},"coordinate_space":"physical"}`)

	// Fixed scale of 2 avoids the Screen module, which needs a running app.
	original := screenScaleProvider
	screenScaleProvider = func() float64 { return 2 }
	defer func() { screenScaleProvider = original }()

	store := newWindowStateStore(dir)
	states, err := store.LoadWindowStates()
	if err != nil {
		t.Fatal(err)
	}
	state, ok := states[mainStateKey]
	if !ok {
		t.Fatalf("missing main state: %v", states)
	}
	want := mygo.WindowState{X: 192, Y: 132, Width: 960, Height: 660}
	if state != want {
		t.Fatalf("got %+v want %+v", state, want)
	}
}

func TestLoadLogicalFrameUsedAsIs(t *testing.T) {
	dir := t.TempDir()
	writeState(t, dir, `{"main":{"x":10,"y":20,"width":1280,"height":800},"coordinate_space":"logical"}`)
	store := newWindowStateStore(dir)

	states, err := store.LoadWindowStates()
	if err != nil {
		t.Fatal(err)
	}
	if states[mainStateKey] != (mygo.WindowState{X: 10, Y: 20, Width: 1280, Height: 800}) {
		t.Fatalf("got %+v", states[mainStateKey])
	}
}

func TestLoadSkipsTooSmallFrame(t *testing.T) {
	dir := t.TempDir()
	writeState(t, dir, `{"main":{"x":0,"y":0,"width":320,"height":240},"coordinate_space":"logical"}`)
	store := newWindowStateStore(dir)

	states, err := store.LoadWindowStates()
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := states[mainStateKey]; ok {
		t.Fatalf("frame below the minimum should be ignored: %v", states)
	}
}

func TestLoadMissingFileReturnsNil(t *testing.T) {
	store := newWindowStateStore(t.TempDir())
	states, err := store.LoadWindowStates()
	if err != nil || states != nil {
		t.Fatalf("got states=%v err=%v", states, err)
	}
}

func TestLoadDamagedFileFallsBackToNil(t *testing.T) {
	dir := t.TempDir()
	writeState(t, dir, "{not json")
	store := newWindowStateStore(dir)
	states, err := store.LoadWindowStates()
	if err != nil || states != nil {
		t.Fatalf("got states=%v err=%v", states, err)
	}
}

func TestLoadPrefersMyGoSectionOverLegacy(t *testing.T) {
	dir := t.TempDir()
	writeState(t, dir, `{"main":{"x":1,"y":2,"width":480,"height":400},"mygo":{"main":{"x":30,"y":40,"width":1000,"height":700,"maximized":true}}}`)
	store := newWindowStateStore(dir)

	states, err := store.LoadWindowStates()
	if err != nil {
		t.Fatal(err)
	}
	state := states[mainStateKey]
	if state.X != 30 || state.Width != 1000 || !state.Maximized {
		t.Fatalf("mygo section should win, got %+v", state)
	}
}

func TestSaveRoundTripKeepsLegacyFieldReadable(t *testing.T) {
	dir := t.TempDir()
	store := newWindowStateStore(dir)

	err := store.SaveWindowStates(map[string]mygo.WindowState{
		mainStateKey: {X: 12, Y: 34, Width: 1200, Height: 800, Maximized: true},
	})
	if err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, "window-state.json"))
	if err != nil {
		t.Fatal(err)
	}
	var doc map[string]any
	if err := json.Unmarshal(data, &doc); err != nil {
		t.Fatal(err)
	}
	main, ok := doc["main"].(map[string]any)
	if !ok {
		t.Fatalf("legacy main frame missing: %v", doc)
	}
	if main["x"].(float64) != 12 || main["width"].(float64) != 1200 {
		t.Fatalf("legacy frame wrong: %v", main)
	}
	if doc["coordinate_space"] != "logical" {
		t.Fatalf("coordinate_space should be logical, got %v", doc["coordinate_space"])
	}

	// A second load through the same file must prefer the mygo section.
	states, err := store.LoadWindowStates()
	if err != nil {
		t.Fatal(err)
	}
	if states[mainStateKey].Maximized != true || states[mainStateKey].Width != 1200 {
		t.Fatalf("round-trip lost data: %+v", states[mainStateKey])
	}
}
