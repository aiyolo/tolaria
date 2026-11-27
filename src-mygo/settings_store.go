package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
)

// Settings mirrors the Rust `Settings` struct (src-tauri/src/settings.rs).
// Every field is optional (nullable) and serialised with the same snake_case
// JSON name so the unchanged frontend reads it exactly as before.
type Settings struct {
	AutoPullIntervalMinutes         *int    `json:"auto_pull_interval_minutes"`
	GitEnabled                      *bool   `json:"git_enabled"`
	GitPath                         *string `json:"git_path"`
	GitProvider                     *string `json:"git_provider"`
	GitWSLDistro                    *string `json:"git_wsl_distro"`
	AutogitEnabled                  *bool   `json:"autogit_enabled"`
	AutogitUseAICommitMessages      *bool   `json:"autogit_use_ai_commit_messages"`
	AutogitIdleThresholdSeconds     *int    `json:"autogit_idle_threshold_seconds"`
	AutogitInactiveThresholdSeconds *int    `json:"autogit_inactive_threshold_seconds"`
	AutoAdvanceInboxAfterOrganize   *bool   `json:"auto_advance_inbox_after_organize"`
	TelemetryConsent                *bool   `json:"telemetry_consent"`
	CrashReportingEnabled           *bool   `json:"crash_reporting_enabled"`
	AnalyticsEnabled                *bool   `json:"analytics_enabled"`
	AnonymousID                     *string `json:"anonymous_id"`
	ReleaseChannel                  *string `json:"release_channel"`
	AutomaticUpdateChecksEnabled    *bool   `json:"automatic_update_checks_enabled"`
	ThemeMode                       *string `json:"theme_mode"`
	UILanguage                      *string `json:"ui_language"`
	DateDisplayFormat               *string `json:"date_display_format"`
	NoteWidthMode                   *string `json:"note_width_mode"`
	SidebarTypePluralizationEnabled *bool   `json:"sidebar_type_pluralization_enabled"`
	InitialH1AutoRenameEnabled      *bool   `json:"initial_h1_auto_rename_enabled"`
	AIFeaturesEnabled               *bool   `json:"ai_features_enabled"`
	DefaultAIAgent                  *string `json:"default_ai_agent"`
	DefaultAITarget                 *string `json:"default_ai_target"`
	AIModelProviders                any     `json:"ai_model_providers"`
	AIWorkspaceConversations        any     `json:"ai_workspace_conversations"`
	HideGitignoredFiles             *bool   `json:"hide_gitignored_files"`
	AllNotesShowPDFs                *bool   `json:"all_notes_show_pdfs"`
	AllNotesShowImages              *bool   `json:"all_notes_show_images"`
	AllNotesShowUnsupported         *bool   `json:"all_notes_show_unsupported"`
	MultiWorkspaceEnabled           *bool   `json:"multi_workspace_enabled"`
}

// UI language aliases, copied from the Rust SUPPORTED_UI_LANGUAGE_ALIASES table
// so a stored value normalises to the same canonical code.
var uiLanguageAliases = map[string]string{
	"en": "en", "en-us": "en", "en-gb": "en", "en-ca": "en", "en-au": "en",
	"it": "it-IT", "it-it": "it-IT",
	"fr": "fr-FR", "fr-fr": "fr-FR",
	"de": "de-DE", "de-de": "de-DE",
	"ru": "ru-RU", "ru-ru": "ru-RU",
	"es-es": "es-ES", "pt-br": "pt-BR", "pt-pt": "pt-PT",
	"es-419": "es-419", "es-ar": "es-419", "es-bo": "es-419", "es-cl": "es-419",
	"es-co": "es-419", "es-cr": "es-419", "es-cu": "es-419", "es-do": "es-419",
	"es-ec": "es-419", "es-gt": "es-419", "es-hn": "es-419", "es-mx": "es-419",
	"es-ni": "es-419", "es-pa": "es-419", "es-pe": "es-419", "es-pr": "es-419",
	"es-py": "es-419", "es-sv": "es-419", "es-us": "es-419", "es-uy": "es-419",
	"es-ve": "es-419",
	"zh":    "zh-CN", "zh-cn": "zh-CN", "zh-hans": "zh-CN", "zh-sg": "zh-CN",
	"zh-tw": "zh-TW", "zh-hant": "zh-TW", "zh-hk": "zh-TW", "zh-mo": "zh-TW",
	"ja": "ja-JP", "ja-jp": "ja-JP",
	"ko": "ko-KR", "ko-kr": "ko-KR",
	"vi": "vi", "vi-vn": "vi",
	"pl": "pl-PL", "pl-pl": "pl-PL",
	"be": "be-BY", "be-by": "be-BY", "be-latn": "be-Latn",
	"id": "id-ID", "id-id": "id-ID",
	"sk": "sk-SK", "sk-sk": "sk-SK",
}

var supportedAIAgents = map[string]bool{
	"claude_code": true, "codex": true, "copilot": true, "opencode": true,
	"pi": true, "antigravity": true, "kiro": true, "hermes": true,
}

func trimOptionalString(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*v)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func positiveOptionalInt(v *int) *int {
	if v == nil || *v <= 0 {
		return nil
	}
	return v
}

func normalizeOneOf(value *string, allowed ...string) *string {
	if value == nil {
		return nil
	}
	candidate := strings.ToLower(strings.TrimSpace(*value))
	for _, opt := range allowed {
		if candidate == opt {
			return &candidate
		}
	}
	return nil
}

func normalizeDefaultAIAgent(value *string) *string {
	if value == nil {
		return nil
	}
	agent := strings.ToLower(strings.TrimSpace(*value))
	if agent == "gemini" {
		agent = "antigravity"
	}
	if supportedAIAgents[agent] {
		return &agent
	}
	return nil
}

func normalizeUILanguage(value *string) *string {
	if value == nil {
		return nil
	}
	code := strings.ToLower(strings.ReplaceAll(strings.TrimSpace(*value), "_", "-"))
	if code == "" {
		return nil
	}
	if canonical, ok := uiLanguageAliases[code]; ok {
		return &canonical
	}
	return nil
}

func normalizeReleaseChannel(value *string) *string {
	if value == nil {
		return nil
	}
	if strings.EqualFold(strings.TrimSpace(*value), "alpha") {
		alpha := "alpha"
		return &alpha
	}
	return nil
}

// normalizeSettings applies the same field normalisation the Rust backend does
// on load/save so a stale or hand-edited settings.json cannot poison the app.
func normalizeSettings(s Settings) Settings {
	s.GitPath = trimOptionalString(s.GitPath)
	s.GitProvider = normalizeOneOf(s.GitProvider, "native", "wsl")
	s.GitWSLDistro = trimOptionalString(s.GitWSLDistro)
	s.AutogitIdleThresholdSeconds = positiveOptionalInt(s.AutogitIdleThresholdSeconds)
	s.AutogitInactiveThresholdSeconds = positiveOptionalInt(s.AutogitInactiveThresholdSeconds)
	s.AnonymousID = trimOptionalString(s.AnonymousID)
	s.ReleaseChannel = normalizeReleaseChannel(s.ReleaseChannel)
	s.ThemeMode = normalizeOneOf(s.ThemeMode, "light", "dark", "system", "hybrid")
	s.UILanguage = normalizeUILanguage(s.UILanguage)
	s.DateDisplayFormat = normalizeOneOf(s.DateDisplayFormat, "us", "european", "friendly", "iso")
	s.NoteWidthMode = normalizeOneOf(s.NoteWidthMode, "normal", "wide")
	s.DefaultAIAgent = normalizeDefaultAIAgent(s.DefaultAIAgent)
	s.DefaultAITarget = trimOptionalString(s.DefaultAITarget)
	return s
}

// loadSettingsAt reads settings.json, dropping the retired `hidden_defaults`
// key the Rust backend used to strip, and normalising the result. A missing
// file yields the zero Settings (all-null), matching Rust.
func loadSettingsAt(path string) (Settings, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return Settings{}, nil
		}
		return Settings{}, err
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return Settings{}, err
	}
	delete(raw, "hidden_defaults")
	var s Settings
	if len(raw) > 0 {
		rebuilt, err := json.Marshal(raw)
		if err != nil {
			return Settings{}, err
		}
		if err := json.Unmarshal(rebuilt, &s); err != nil {
			return Settings{}, err
		}
	}
	return normalizeSettings(s), nil
}

func saveSettingsAt(path string, s Settings) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

// GetSettings returns the persisted settings, normalised.
func (v Vaults) GetSettings() (Settings, error) {
	path, err := v.resolve("settings.json")
	if err != nil {
		return Settings{}, err
	}
	return loadSettingsAt(path)
}

// SaveSettings normalises and persists settings to the current namespace.
func (v Vaults) SaveSettings(settings Settings) error {
	path, err := v.writePath("settings.json")
	if err != nil {
		return err
	}
	return saveSettingsAt(path, normalizeSettings(settings))
}
