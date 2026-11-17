# ui-sdk UI migration plan

This fork is migrating application-owned UI from shadcn/Radix wrappers and hand-written ARIA to the official `@ui-sdk/react` components. See [ADR 0303](adr/0303-ui-sdk-application-ui.md) for the decision and scope boundary.

## Scope

In scope:

- `src/App.tsx` and the application-owned surfaces in `src/components`
- Shell, sidebar, note list, status bar, settings, dialogs, menus, command/quick-open/search surfaces, selectors, toasts and inspector controls
- Agent-ready behavior and tests for each migrated surface

Out of scope unless explicitly re-planned:

- BlockNote, CodeMirror and tldraw internal DOM
- dnd-kit and native Tauri drag/drop internals
- react-virtuoso virtualization internals
- `apps/mobile` native UI

## Rules for every batch

1. Follow the installed `ui-sdk` skill and the matching page under `node_modules/@ui-sdk/react/docs/components/`.
2. Import each component from its own entry, for example `@ui-sdk/react/button`; never import from the package root.
3. Compose the documented root and parts. Use `render` instead of `as`/`asChild`.
4. Use `defaultValue`/`defaultChecked` or controlled `value` with `onValueChange`.
5. Give every interactive part an accessible name. Tabs, menus, toolbars, trees, resizable groups and field controls need explicit names.
6. Style through Tolaria tokens plus `data-slot` and state attributes. Do not import `@ui-sdk/core/web.css` globally.
7. Add an agent-ready test with `createAgent()`: assert every on-page ui-sdk component has a name, then drive at least one control by name.
8. Keep behavior and localization intact. No new hard-coded user-facing copy.
9. Run focused Vitest, then `pnpm lint`, `npx tsc --noEmit`, and the full Vitest suite before the batch is called done.

## Batches

| Batch | Surface | Status | Notes |
|---|---|---|---|
| 0 | Home two-column workspace | Done | `Resizable` + `Tabs`, named controls, agent-ready test, `@layer ui-sdk;` |
| 1a | `Separator`, `Switch`, `Checkbox` adapters | Done | Internal implementations replaced; existing props and visual contracts preserved; 12 agent/keyboard tests |
| 1b | `Button`, `Input`, `Textarea` adapters | Done | `asChild` mapped to `render`; Tailwind conflict merge restored; 11 agent/keyboard tests |
| 1c | `Toast`, `ColorInput` | Done | `ToastRegion`/`ToastItem` and ui-sdk Color Picker; no new locale keys; 15 tests |
| 1d | Shared `Tooltip` / `ActionTooltip` adapter | Done | `ui/tooltip.tsx` now composes `@ui-sdk/react/tooltip`; keeps `TooltipProvider` compatibility, `asChild` via `render`, `data-slot="tooltip-content"`, zoom-aware content sizing and error-boundary recovery; tooltip/ref/zoom/recovery tests pass |
| 1e | Shared `Popover` adapter | Done | `ui/popover.tsx` composes `@ui-sdk/react/popover`; keeps `asChild`, `PopoverAnchor` compatibility export, macOS Escape surface ref and existing popover classes; date/property popovers and overlay presence tests pass |
| 2 | Theme mode and other segmented/radio controls | Done | `SegmentedControl` + indicator + items from `@ui-sdk/react/segmented-control`; four locale labels, single tab stop, arrow/Space selection, save payload and agent-ready tests |
| 3 | Dialogs and confirmations | In progress | Create Type/Note/View dialogs migrated (3b); high-risk confirm/commit dialogs migrated (3c); remaining high-risk feedback/conflict/telemetry dialogs migrated (3d); focus via `initialFocus`, Cancel via `DialogClose`, `data-agent-hidden` on FilterBuilder (batch 5) |
| 3a | Settings Select/Label/Field controls | Done | 已迁移 Select/Label: shared `SelectControl` and settings labels now use `@ui-sdk/react` |
| 3c | High-risk confirm/commit dialogs | Done | `ConfirmDeleteDialog` → `@ui-sdk/react/alert-dialog` (destructive Close with `value="confirm"`, `data-agent-confirm`, focus via `initialFocus`, Enter dedupe and window-capture Enter kept; AlertDialog never closes on outside press by design — behavior preserved, cancel-outside assertions unchanged), `GitRequiredModal` → AlertDialog (`dismissible={!creating}` keeps it open while Git init runs; three uniquely named actions, error surface preserved), `CommitDialog` → `Dialog` + `Field`/`FieldLabel`/`Textarea` (`onValueChange`, `initialFocus`, Cmd/Ctrl+Enter and Escape kept), `AccessRevokedDialog` → `Dialog` with `dismissible={false}` (Escape and outside press refuse to close); `*.uisdk.test.tsx` cover naming, agent press, refused-vs-allowed confirm and dismissal guards |
| 3d | Remaining high-risk dialogs (feedback, conflict resolver, telemetry consent) | Done | `FeedbackDialog` → `Dialog` with an explicit `DialogClose aria-label="Close"` (80ms opener focus + command-palette reopen, exact analytics payloads/order, scrollable content and existing tooltips/locale keys all kept); `ConflictResolverModal` → `Dialog` keeping single-key K/T/O/Enter, Escape, ArrowUp/Down + Tab row navigation, every testid and Commit/Cancel (row buttons gained unique `aria-label`s; ui-sdk's modal Tab trap coexists with the row hijack — the row handler still wins because it calls `preventDefault`, so the documented trade-off is that Tab moves the row highlight while the trap separately keeps focus inside the dialog); `TelemetryConsentDialog` → `AlertDialog defaultOpen dismissible={false}` replacing the `OnboardingShell` overlay, with the drag region moved onto the `AlertDialogBackdrop` (the surrounding surface, keeping `telemetry-consent-shell`) and `data-no-drag` on the content card, initial focus on decline, error recovery and both callbacks preserved. `*.uisdk.test.tsx` cover naming, agent press and callback/analytics assertions |
| 3e | Remaining dialogs and note-list menus | Done | `AddRemoteModal`, `CloneVaultModal`, `ShareDialog`, `SharedWithMeDialog` and `RetargetNoteDialog` → `@ui-sdk/react/dialog` composition (Backdrop/Content/Title/Description + explicit `DialogClose` for the close button); `NoteListChangesMenuView`'s `ChangeConfirmDialog` and `NoteListContextMenuView`'s `NoteListRenameDialog` → `Dialog` with `DialogClose` cancel. Preserved `open`/`onOpenChange`, `data-testid`s, locale keys, analytics, busy/error state, `initialFocus` on the first field, Escape/backdrop dismissal, form submission and every real callback. Destructive discard confirm carries `data-agent-confirm`; each surface has a `*.uisdk.test.tsx` covering snapshot naming plus an agent `setValue`/`press` driving the real callback (and a refused→allowed confirm for the destructive one). |
| 3b | Create Type/Note/View dialogs | Done | `@ui-sdk/react/dialog` composition (Backdrop/Content/Title/Description/Close), Field/FieldLabel on inputs, `initialFocus` replaces setTimeout, agent-ready tests verify naming/fill/press/close |
| 4 | Field-backed forms | Planned | `Field`, `FieldLabel`, `FieldDescription`, `FieldError` around ui-sdk controls |
| 5 | Combobox family | Done | Leaf selectors migrated: `FormatSelector` uses `Select` + `SelectValue`/`SelectItemIndicator` with `onValueChange`, `IconEditableValue` uses `Autocomplete` with typed-value and icon submission, `FilterFieldCombobox` uses `Combobox` with grouped options; `TypeSelector` and `WorkspaceSelector` now use `@ui-sdk/react/combobox` with search, None/create-missing-type flows and locale labels preserved; `ListPropertiesPopover` uses ui-sdk `Popover` + `Listbox multiple` + `Checkbox`/`CheckboxGroup` with dnd-kit drag confined to a separate handle. `LeafSelectors.uisdk.test.tsx` and `SearchSelectors.uisdk.test.tsx` cover naming, snapshot kinds and agent setValue/setChecked with real callbacks. |
| 5b | Select family | Done | `AddPropertyForm`, `FilterBuilder`, `GitRepositorySelect`, `RoleSelect`, `ShareInviteForm` and the calendar month/year dropdown now use `@ui-sdk/react/select` (`Select`/`SelectTrigger`/`SelectValue`/`SelectContent`/`SelectItem`/`SelectItemIndicator`, with `SelectGroup` in the calendar). Each root receives `items` so `SelectValue` shows the localized label instead of the internal value; `value`/`onValueChange`, placeholder, disabled, ids, testids, aria-labels and layout are preserved with no new locale keys. New `*.uisdk.test.tsx` files check snapshot naming and an agent `setValue` that drives the real `onChange`/`onAdd`/`setScope`/`setRole` callbacks. |
| 5c | Code-block language Select | Done | `codeBlockLanguageControls` now uses `@ui-sdk/react/select` with localized language labels and an accessible trigger name; the last consumer of `src/components/ui/select.tsx` is gone, so the Radix Select wrapper is deleted. |
| 6 | Command palette, quick open, search, autocomplete | Done | Command palette uses `Command` inside `Dialog`; quick open uses `Dialog` + `Input` + `Listbox` with keyboard/focus preserved; search uses `Input` + `Listbox` composition; note autocomplete uses `Autocomplete`; combined agent-ready test asserts names, sets query and selects a result |
| 7 | Menus and tree | Done | Mid-risk menus migrated: `SheetContextMenu`, `NoteListContextMenu(View)` and `SortDropdown` use `@ui-sdk/react/menu` composition with zoom-aware anchors, viewport insets, Escape/focus contracts, agent-confirmed destructive delete and `MenusMid.uisdk.test.tsx`; tree body unchanged |
| 7a | Right-click menus (changes view, folder tree) | Done | `Menu`/`MenuContent`/`MenuItem`/`MenuSeparator`/`createMenuController` from `@ui-sdk/react/menu`; `{x,y}` anchors keep zoom normalization and 8px inset; ui-sdk owns dismissal; Shift+F10 anchor, confirm Dialog, `canRenameDelete` items, rename-input focus, Tauri right-click suppression, note-drop and Neighborhood Escape behavior covered by focused tests and an agent test. `SheetContextMenu`, `NoteListContextMenu`, `SortDropdown` and the `FolderTree` body remain unchanged. |
| 7b | Sidebar sections, view actions, group header, visibility popover | Done | View and Type context menus use `@ui-sdk/react/menu` (`Menu`/`MenuContent`/`MenuItem`/`MenuItemIcon`/`MenuSeparator`, uncontrolled `defaultOpen` fed by the existing pointer / Shift+F10 anchors) with zoom-normalized `{x,y}` anchors, preserved testids and locale keys; `VisibilityPopover` uses `@ui-sdk/react/popover` anchored to its section container with the existing `Checkbox` options and callbacks; `SidebarGroupHeader` toggle exposes `aria-expanded`; `Sidebar.uisdk.test.tsx` covers snapshot naming plus agent `setOpen`/`press`/`setChecked` against real callbacks. dnd-kit drag behavior untouched. |
| 7c | Breadcrumb bar overflow menu + collection layout header menus | Done | `BreadcrumbBar`'s overflow menu and `BreadcrumbOverflowMenuTrigger` use `@ui-sdk/react/menu` (`Menu`/`MenuTrigger`/`MenuContent`/`MenuItem`) with the trigger rendered through the shared `Button` (`render`, so `data-slot="button"` and the toolbar CSS reset are kept), a tooltip-control trigger and pointer-down deferral so the menu still waits for a completed click. `CollectionLayoutControls`' `LayoutMenu`/`GroupByMenu` use `Menu`/`MenuTrigger`/`MenuContent`/`MenuRadioGroup`/`MenuRadioItem`/`MenuGroupLabel`/`MenuItemIndicator` with `modal={false}` (WebKitGTK window shift), `data-[open]` trigger styling and accessible names. Preserved testids, locale keys, the `onLayoutChange`/`onGroupByChange` callbacks without leaking change details, `align="end"`/4px offsets, `--available-height` scroll caps, focus return and top-layer rendering that replaces the Radix portal. `BreadcrumbBar.uisdk.test.tsx` and `CollectionLayoutControls.uisdk.test.tsx` cover snapshot naming plus agent `setOpen`/`press` against the real callbacks. |
| 7d | AI workspace target/permission menus and status-bar AI agents badge | Done | `AiAgentModelPicker`, `AiWorkspace`'s `PermissionPicker` and `AiAgentsBadge` now use `@ui-sdk/react/menu` (`Menu`/`MenuTrigger`/`MenuContent`/`MenuItem`/`MenuGroupLabel`/`MenuGroup`/`MenuRadioGroup`/`MenuRadioItem`/`MenuItemIndicator`/`MenuSeparator`), with `render` replacing `asChild` on the shared `Button`. Each labeled section gets its own uniquely named `MenuRadioGroup`, so strict mode no longer reports duplicate `group-label` keys; radio selection, check indicators, disabled/busy triggers, menu groupings, testids, locale keys and every real selection callback are preserved, and the CSS variable for available width follows `--available-width`. `src/components/ui/dropdown-menu.tsx` is kept because other components still import it. `AiAgentModelPicker.uisdk.test.tsx` and `AiAgentsBadge.uisdk.test.tsx` cover snapshot naming plus agent `setOpen`/`press` driving `onSelectAgentModel`, `onSelectTarget`, `onSetDefaultAgent` and `onSetDefaultTarget`. |
| 8 | Global shortcuts | Planned | Use `useShortcut` with explicit scope; editor `Cmd/Ctrl+Z` and IME behavior must remain unchanged |
| 9 | Note list body | Partial — filters migrated, listbox kept | `FilterPills`/`InboxFilterPills` use `SegmentedControl` from `@ui-sdk/react/segmented-control`: the orphan `role="tab"` (no tablist) is gone, controlled selection goes through `onValueChange`, and testids, filter values and callbacks are unchanged; `NoteListBody.uisdk.test.tsx` covers snapshot naming plus agent `setValue` with real callbacks. The `NoteListLayout` container `role="listbox"` and `NoteItem` `role="option"` stay unchanged: `@ui-sdk/react/listbox` owns keyboard, focus and selection over its items, which would fight the existing `useNoteListKeyboard` handlers and react-virtuoso's viewport/`scrollIntoView` contract (see High-risk areas), so the virtualized list is not migrated. |
| 10 | Status bar | Done | `git-status-popup` and `vault-menu-popover` hand-written `position: absolute` panels moved to `@ui-sdk/react/popover` composition (`Popover` + `PopoverTrigger` + named `PopoverContent`); `useMacosDismissableEscapeSurfaceRef` is attached to each content ref so native macOS Escape still reaches the popover. Trigger styling, `data-testid`s, locale keys, analytics, `onSwitchVault`/`onSetDefaultWorkspace`/`onTriggerSync` callbacks and the `conflict`/`pull_required` sync shortcuts (via `onOpenChange` cancellation) are unchanged. The `VaultMenuList` rows stay hand-written: each row nests a mount checkbox, hover-revealed open/remove buttons and a dnd-kit drag handle, which a `Menu`/`MenuItem` role cannot host, so dnd-kit and nested actions are preserved. `StatusBar.uisdk.test.tsx` covers snapshot naming plus agent `setOpen`, `press` and `setChecked` against the real callbacks. |

## High-risk areas

- **Focus ownership:** existing guards inspect Radix-specific DOM markers. Update them when a surface moves to ui-sdk.
- **Context menus:** Tauri native menu events and coordinate-based portals interact with menu capture and Escape handling.
- **Drag and drop:** ui-sdk has no drop-in Kanban or transfer list in 0.1.0-beta.1. Keep dnd-kit until a `createReorder`/`createTransfer` implementation is designed.
- **Virtualized lists:** do not replace react-virtuoso viewport contracts while changing list item roles.
- **Editor shortcuts:** BlockNote/CodeMirror key handling and Chinese IME composition must not be intercepted by ui-sdk shortcuts.

## Completion criteria

The migration is complete when:

- Application-owned interactive controls no longer use raw ARIA roles or shadcn/Radix behavior wrappers.
- Every migrated surface has an agent-ready test.
- Focus, keyboard, localization and visual regressions are covered by focused tests and a real browser check.
- Full lint, typecheck, Vitest, web build and Windows installer build pass.
