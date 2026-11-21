---
type: ADR
id: "0304"
title: "Restore multiple note tabs"
status: active
date: 2026-11-21
Platform: desktop
Supersedes: "0003"
---

## Context

ADR 0003 removed the original tab bar to simplify the editor and replace it with navigation history. Users now need to keep several notes open while moving between them, and the existing `useTabManagement` state already retains content for notes opened through the editor. We can expose that ability without rebuilding the old tab subsystem or moving editor ownership out of `App.tsx`.

## Decision

- **A note tab strip lives above the breadcrumb bar.** `NoteTabBar` uses the ui-sdk `Tabs` primitives to list open notes, switches the active note without reloading, and exposes one close action for the active tab.
- **Selecting a note opens or reuses a tab.** `handleSelectNote` appends a new `Tab` or updates the existing tab for the same vault path; it no longer replaces the current note. `handleReplaceActiveTab` keeps its replace semantics for flows that explicitly ask for it.
- **Closing picks the adjacent tab.** `closeTab` removes the tab, activates its neighbor, and runs the existing `beforeNavigate` save boundary when the closed tab was active.
- **The sidebar has one search surface.** The separate Quick Open row is removed. The remaining search field opens the full-text search panel; Quick Open remains available from its command and Cmd/Ctrl+K.

## Consequences

- Multiple notes can be compared by switching tabs; tab content stays in the existing note-content cache.
- Navigation history (Cmd+[/]) stays scoped to the active tab while tabs preserve the set of open notes.
- The editor remains a single mounted surface, so rich-editor and raw-editor ownership do not multiply per tab.
- Tab close controls are explicit; there is no browser-style drag-reorder or session restore in this iteration.

## Alternatives

- **Restore the historical full tab subsystem**: rejected because it recreates a large state surface that is not needed for switching between cached notes.
- **Keep single-note replacement plus a separate "open in new tab" gesture**: rejected because the default note click would still discard the user's current context.
- **Use browser tabs in the note list**: rejected because it would duplicate selection state between the note list and the editor.

## Related

- Supersedes ADR 0003 (`docs/adr/0003-single-note-open-at-a-time.md`).
- Editor architecture: `docs/ARCHITECTURE.md` Four-Panel Layout.
