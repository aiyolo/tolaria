package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func ptr[T any](v T) *T { return &v }

func TestSettingsRoundTripNormalizes(t *testing.T) {
	dir := t.TempDir()
	svc := Vaults{ConfigDir: dir}

	in := Settings{
		GitPath:        ptr("  /usr/bin/git  "),
		ThemeMode:      ptr("DARK"),
		DefaultAIAgent: ptr("gemini"),
		ReleaseChannel: ptr("ALPHA"),
		NoteWidthMode:  ptr("wide"),
	}
	if err := svc.SaveSettings(in); err != nil {
		t.Fatal(err)
	}
	got, err := svc.GetSettings()
	if err != nil {
		t.Fatal(err)
	}
	if got.GitPath == nil || *got.GitPath != "/usr/bin/git" {
		t.Fatalf("git_path = %v, want trimmed", got.GitPath)
	}
	if got.ThemeMode == nil || *got.ThemeMode != "dark" {
		t.Fatalf("theme_mode = %v, want dark", got.ThemeMode)
	}
	if got.DefaultAIAgent == nil || *got.DefaultAIAgent != "antigravity" {
		t.Fatalf("default_ai_agent = %v, want antigravity (gemini alias)", got.DefaultAIAgent)
	}
	if got.ReleaseChannel == nil || *got.ReleaseChannel != "alpha" {
		t.Fatalf("release_channel = %v, want alpha", got.ReleaseChannel)
	}
	if got.NoteWidthMode == nil || *got.NoteWidthMode != "wide" {
		t.Fatalf("note_width_mode = %v, want wide", got.NoteWidthMode)
	}
}

func TestSettingsDropsInvalidEnumValues(t *testing.T) {
	dir := t.TempDir()
	svc := Vaults{ConfigDir: dir}
	if err := svc.SaveSettings(Settings{ThemeMode: ptr("neon"), GitProvider: ptr("svn")}); err != nil {
		t.Fatal(err)
	}
	got, err := svc.GetSettings()
	if err != nil {
		t.Fatal(err)
	}
	if got.ThemeMode != nil {
		t.Fatalf("theme_mode = %v, want nil for invalid", *got.ThemeMode)
	}
	if got.GitProvider != nil {
		t.Fatalf("git_provider = %v, want nil for invalid", *got.GitProvider)
	}
}

func TestSettingsMissingFileIsZero(t *testing.T) {
	svc := Vaults{ConfigDir: t.TempDir()}
	got, err := svc.GetSettings()
	if err != nil {
		t.Fatal(err)
	}
	if got.ThemeMode != nil || got.AutoPullIntervalMinutes != nil {
		t.Fatalf("expected zero settings for missing file, got %+v", got)
	}
}

func TestSettingsIgnoresHiddenDefaultsKey(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "settings.json")
	if err := os.WriteFile(path, []byte(`{"theme_mode":"light","hidden_defaults":["x"]}`), 0o644); err != nil {
		t.Fatal(err)
	}
	got, err := (Vaults{ConfigDir: dir}).GetSettings()
	if err != nil {
		t.Fatal(err)
	}
	if got.ThemeMode == nil || *got.ThemeMode != "light" {
		t.Fatalf("theme_mode = %v, want light", got.ThemeMode)
	}
}

func TestVaultListMissingIsEmpty(t *testing.T) {
	list, err := (Vaults{ConfigDir: t.TempDir()}).LoadVaultList()
	if err != nil {
		t.Fatal(err)
	}
	if list.Vaults == nil || len(list.Vaults) != 0 {
		t.Fatalf("vaults = %v, want empty non-nil slice", list.Vaults)
	}
	if list.ActiveVault != nil {
		t.Fatalf("active_vault = %v, want nil", list.ActiveVault)
	}
}

func TestVaultListRoundTripExpandsTilde(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)

	dir := t.TempDir()
	svc := Vaults{ConfigDir: dir}
	in := VaultList{
		Vaults:      []VaultRef{{Label: "main", Path: "~/Workspace/vault"}},
		ActiveVault: ptr("~/Workspace/vault"),
	}
	if err := svc.SaveVaultList(in); err != nil {
		t.Fatal(err)
	}
	got, err := svc.LoadVaultList()
	if err != nil {
		t.Fatal(err)
	}
	wantPath := filepath.Join(home, "Workspace", "vault")
	if got.Vaults[0].Path != wantPath {
		t.Fatalf("vault path = %q, want %q", got.Vaults[0].Path, wantPath)
	}
	if got.ActiveVault == nil || *got.ActiveVault != wantPath {
		t.Fatalf("active_vault = %v, want %q", got.ActiveVault, wantPath)
	}
}

func TestVaultListSerializesEmptySlicesNotNull(t *testing.T) {
	dir := t.TempDir()
	svc := Vaults{ConfigDir: dir}
	if err := svc.SaveVaultList(VaultList{}); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, "vaults.json"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(data), `"vaults": []`) {
		t.Fatalf("vaults.json should encode empty slice, got %s", data)
	}
	if !strings.Contains(string(data), `"hidden_defaults": []`) {
		t.Fatalf("vaults.json should encode empty hidden_defaults, got %s", data)
	}
}

func TestCheckVaultExists(t *testing.T) {
	dir := t.TempDir()
	svc := Vaults{ConfigDir: t.TempDir()}
	if !svc.CheckVaultExists(dir) {
		t.Fatal("existing directory should be a vault")
	}
	if svc.CheckVaultExists(filepath.Join(dir, "missing")) {
		t.Fatal("missing directory should not be a vault")
	}
	file := filepath.Join(dir, "file.md")
	if err := os.WriteFile(file, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if svc.CheckVaultExists(file) {
		t.Fatal("a regular file should not be a vault")
	}
}

func TestGetDefaultVaultPath(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	got, err := (Vaults{}).GetDefaultVaultPath()
	if err != nil {
		t.Fatal(err)
	}
	want := filepath.Join(home, "Documents", "Getting Started")
	if got != want {
		t.Fatalf("default vault path = %q, want %q", got, want)
	}
}

func TestConfigResolvePrefersLegacyWhenCurrentMissing(t *testing.T) {
	root := t.TempDir()
	t.Setenv(envConfigRoot, root)
	// Seed only the legacy namespace.
	legacy := filepath.Join(root, legacyNamespace)
	if err := os.MkdirAll(legacy, 0o755); err != nil {
		t.Fatal(err)
	}
	legacyFile := filepath.Join(legacy, "settings.json")
	if err := os.WriteFile(legacyFile, []byte(`{"theme_mode":"dark"}`), 0o644); err != nil {
		t.Fatal(err)
	}
	resolved, err := resolveConfigFile("settings.json")
	if err != nil {
		t.Fatal(err)
	}
	if resolved != legacyFile {
		t.Fatalf("resolved = %q, want legacy %q", resolved, legacyFile)
	}
	preferred, err := preferredConfigFile("settings.json")
	if err != nil {
		t.Fatal(err)
	}
	if preferred != filepath.Join(root, currentNamespace, "settings.json") {
		t.Fatalf("preferred = %q, want current namespace", preferred)
	}
}
