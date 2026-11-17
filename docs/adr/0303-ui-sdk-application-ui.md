---
type: ADR
id: "0303"
title: "Application UI is built from ui-sdk behaviors"
status: active
date: 2026-11-17
Platform: desktop
---

## Context

Tolaria's application UI mixed shadcn/Radix wrappers, native form elements and hand-written ARIA roles. The home workspace was the first surface migrated to `@ui-sdk/react`; it demonstrated that ui-sdk supplies the keyboard, focus, naming and agent-bridge behaviors the app otherwise reimplements. The user explicitly requested a complete UI refactor using ui-sdk, overriding the repository's default shadcn-first rule for this fork.

The editor internals remain third-party surfaces (BlockNote, CodeMirror, tldraw) and are out of scope. Drag and drop is backed by dnd-kit and native Tauri events; ui-sdk 0.1.0-beta.1 has no drop-in Kanban or file-transfer component.

## Decision

- Application-owned interactive UI uses `@ui-sdk/react` components from their individual entry points. Each component follows the documented root/part composition, uses controlled or default state as appropriate, and exposes a name to both people and agents.
- A thin local adapter layer may preserve the existing `src/components/ui/*` import surface while a batch is migrated. Adapters map legacy props such as `variant`, `size` and `asChild` to classes, data attributes and `render`; call sites are migrated after the adapter is proven.
- Styling stays in Tolaria's design tokens. `@layer ui-sdk;` is declared before Tailwind in the global stylesheet. The optional `web.css` theme is not imported globally because its `data-slot` selectors would collide with existing shadcn styles.
- Every migrated interface has an agent-ready test using `createAgent()`. Tests assert that all on-page ui-sdk components have names and that the controls named by the task can be found and changed.
- Migration proceeds from leaf controls, to forms and dialogs, to menus and command surfaces, and finally to global shortcuts. dnd-kit, virtualized lists and editor key handling are preserved until their replacement is explicitly designed.

## Consequences

- Agent calls reach the same state callbacks as pointer and keyboard input; business rules can inspect `details.source === "agent"` or cancel a change.
- Existing CSS and tests that rely on Radix-specific `data-state`, portals or generated ids must be updated when their surface is migrated.
- Some visual primitives that ui-sdk does not provide (card, badge, skeleton, chart) remain application markup.
- During the migration both shadcn and ui-sdk layers coexist. The migration is complete only when application-owned interactive controls no longer rely on raw ARIA roles or shadcn behavior wrappers.

## Alternatives

- Keeping shadcn everywhere was rejected by the explicit product requirement.
- Rewriting the whole application in one pass was rejected because focus ownership, context menus, virtualized lists and editor shortcuts need isolated regression gates.
- Importing ui-sdk's `web.css` was rejected because it would introduce a second theme and collide with existing `data-slot` styling.
