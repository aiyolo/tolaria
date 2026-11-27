# 0305 — MyGo desktop shell (Go) replacing Tauri (Rust)

- **Status:** Proposed (migration in progress)
- **Date:** 2026-11-28
- **Branch:** `mygo-refactor`
- **Plan:** [docs/dev/mygo-refactoring-plan.md](../dev/mygo-refactoring-plan.md)

## Context

The Tolaria desktop app runs on Tauri + Rust (`src-tauri/src`, ~190 files /
52.7k lines, 169 `#[tauri::command]` definitions). The owner asked for a refactor
onto the same Go-based MyGo stack used by the sibling `tcreader` project, whose
Tauri→MyGo migration is complete and documented.

This is a **platform/dependency** change: the desktop shell, the native backend
language, the IPC contract, the packaging toolchain, and the app data directory
ownership all move. It therefore warrants an ADR.

## Decision

1. **Shell:** replace Tauri with MyGo (`github.com/egoist/mygo` v0.10.0, Go 1.27)
   under a new `src-mygo/` module. Windows WebView2 / macOS WKWebView / Linux
   WebKitGTK; NSIS packaging via `go tool mygo build`.
2. **Frontend:** keep React 19 / Vite / UI SDK / BlockNote / Zustand unchanged.
   UI layout and visual language are preserved; only the chrome is re-hosted.
3. **Transition seam:** a Tauri-IPC compatibility shim
   (`src/lib/mygo/tauri-compat.ts`) implements `window.__TAURI_INTERNALS__` so the
   ~95 coupled frontend files run unchanged in the MyGo window during Phase 2.
   Business commands fall back to the existing browser mock until each is ported.
4. **Incremental replacement:** after the shell proves out, the shim and mock
   fallback are removed command-by-command as real Go services land (see plan
   §5–§7).
5. **Data directory:** `%APPDATA%\club.refactoring.tolaria` (the Tauri bundle
   identifier) is reused via `mygo.App.SetPath`, so an in-place upgrade keeps
   `vaults.json`, settings and `window-state.json` readable.
6. **Backend logic:** port `vault/` (14k lines) and `git/` (8k lines) to Go
   (`modernc.org/sqlite`, `go-git`, `fsnotify`); the command layer stays thin.

## Consequences

- Tauri/Rust stays in the tree as the reference implementation until Phase 6,
  then `src-tauri` is deleted.
- The compatibility shim is temporary and couples to the `@tauri-apps/api` IPC
  contract; pin that dependency during the migration.
- MyGo's updater format differs from Tauri's `latest.json`/`.sig`; the release
  feed must be reworked or bridged (plan §9).
- Linux AppImage is not produced by MyGo; keep an external wrapper.
- pnpm is retained (not switching to Bun) because web/mobile/server depend on the
  pnpm workspace; Bun migration is a separate decision.
