package main

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/egoist/mygo"
)

// The Tauri build persisted the main window's frame in
// window-state.json as {"main":{"x":..,"y":..,"width":..,"height":..},
// "coordinate_space":"physical"|"logical"}. MyGo's default store expects its
// own WindowState JSON per key. This store reads the old shape on first load
// (an in-place upgrade then restores the user's frame) and writes MyGo's
// shape, which the old build ignores harmlessly.

const mainStateKey = "main"

// legacyWindowState is the Tauri window-state.json document.
type legacyWindowState struct {
	Main *legacyFrame `json:"main"`
	// CoordinateSpace is "physical" (default) or "logical".
	CoordinateSpace string `json:"coordinate_space"`
}

type legacyFrame struct {
	X      int `json:"x"`
	Y      int `json:"y"`
	Width  int `json:"width"`
	Height int `json:"height"`
}

// tauriWindowStateStore adapts window-state.json between the Tauri and MyGo
// formats.
type tauriWindowStateStore struct {
	path string
}

func newWindowStateStore(dataDir string) *tauriWindowStateStore {
	return &tauriWindowStateStore{path: filepath.Join(dataDir, "window-state.json")}
}

type storedStates struct {
	Main *legacyFrame                `json:"main"`
	MyGo map[string]mygo.WindowState `json:"mygo"`
}

func (s *tauriWindowStateStore) LoadWindowStates() (map[string]mygo.WindowState, error) {
	data, err := os.ReadFile(s.path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	} else if err != nil {
		return nil, err
	}
	var doc map[string]json.RawMessage
	if err := json.Unmarshal(data, &doc); err != nil {
		return nil, nil // damaged file: fall back to defaults, replaced on save
	}

	states := map[string]mygo.WindowState{}
	if raw, ok := doc["mygo"]; ok {
		_ = json.Unmarshal(raw, &states)
	}
	if len(states) > 0 {
		return states, nil
	}

	// First MyGo run over an existing Tauri profile: translate the legacy
	// frame. Tauri saved physical pixels; WindowState wants logical units,
	// so scale down by the primary screen's factor the same way the old
	// restore path did (physical default).
	var legacy legacyWindowState
	if err := json.Unmarshal(data, &legacy); err != nil || legacy.Main == nil {
		return nil, nil
	}
	frame := *legacy.Main
	if legacy.CoordinateSpace != "logical" {
		scale := screenScaleProvider()
		if scale > 0 && scale != 1 {
			frame.Width = int(float64(frame.Width) / scale)
			frame.Height = int(float64(frame.Height) / scale)
			frame.X = int(float64(frame.X) / scale)
			frame.Y = int(float64(frame.Y) / scale)
		}
	}
	if frame.Width >= 480 && frame.Height >= 400 {
		states[mainStateKey] = mygo.WindowState{X: frame.X, Y: frame.Y, Width: frame.Width, Height: frame.Height}
	}
	return states, nil
}

func (s *tauriWindowStateStore) SaveWindowStates(states map[string]mygo.WindowState) error {
	doc := map[string]any{}
	if state, ok := states[mainStateKey]; ok {
		doc["main"] = legacyFrame{X: state.X, Y: state.Y, Width: state.Width, Height: state.Height}
		doc["coordinate_space"] = "logical"
	}
	// Keep MyGo's full state (pixel bounds, maximized) under its own key so
	// repeated MyGo runs are exact while the legacy field stays readable.
	doc["mygo"] = states
	data, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	if err := os.Rename(tmp, s.path); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return nil
}

// screenScaleProvider returns the primary screen's scale factor. It is a
// variable so tests can run without an initialised app (mygo's Screen module
// requires App.Run to have started).
var screenScaleProvider = func() float64 { return mygo.Screen.PrimaryDisplay().ScaleFactor }
