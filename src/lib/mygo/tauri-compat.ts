/**
 * Tauri IPC compatibility layer for running the unchanged Tolaria frontend
 * inside a MyGo window.
 *
 * Tolaria's UI talks to the Rust backend through `@tauri-apps/api` and its
 * plugins, which all funnel into `window.__TAURI_INTERNALS__.invoke(cmd, args)`.
 * When the page runs inside a MyGo window (`window.mygo` is present) this module
 * installs a `__TAURI_INTERNALS__` shim so the React app boots unchanged:
 *
 *  - window / webview / event / dialog / opener / process / clipboard commands
 *    are mapped onto the generated MyGo `Desktop` service and a local event bus;
 *  - the Go close/exit handshake events are auto-approved (Tolaria autosaves);
 *  - every other (business) command is delegated to the existing browser mock
 *    (`src/mock-tauri`), so the shell preview renders with demo data exactly
 *    like `pnpm dev` in a browser.
 *
 * This is the Phase 2 migration seam. Later phases replace the mock fallback
 * command by command with real MyGo `Vaults` / `Notes` / `Search` / `Git` /
 * `AiAgents` bindings, and wire a real unsaved-changes guard in place of the
 * auto-approve. See docs/dev/mygo-refactoring-plan.md.
 */
import { Desktop, Vaults, events } from "./bindings";
import { isMyGo } from "./runtime";

type InvokeArgs = Record<string, unknown> | undefined;
type CallbackFn = (payload: unknown) => void;

interface TauriMetadata {
  currentWindow: { label: string };
  currentWebview: { label: string };
  [key: string]: unknown;
}

interface TauriInternals {
  invoke<T>(cmd: string, args?: InvokeArgs, options?: unknown): Promise<T>;
  transformCallback(callback: CallbackFn, once?: boolean): number;
  unregisterCallback(id: number): void;
  convertFileSrc(path: string, protocol?: string): string;
  metadata: TauriMetadata;
  callbacks: Record<number, CallbackFn>;
  [key: string]: unknown;
}

// ---- callback registry (what Tauri normally evals into) ----------------------

const callbacks = new Map<number, { fn: CallbackFn; once: boolean }>();
let nextCallbackId = 1;

function transformCallback(fn: CallbackFn, once = false): number {
  const id = nextCallbackId++;
  callbacks.set(id, { fn, once });
  return id;
}

function unregisterCallback(id: number): void {
  callbacks.delete(id);
}

// ---- event bus (Tauri `listen`/`emit` plugin) -------------------------------

interface EventListener {
  event: string;
  handlerId: number;
}
const listenersByEventId = new Map<number, EventListener>();
const eventIdsByEvent = new Map<string, Set<number>>();
let nextEventId = 1;

function listenEvent(event: string, handlerId: number): number {
  const eventId = nextEventId++;
  listenersByEventId.set(eventId, { event, handlerId });
  let set = eventIdsByEvent.get(event);
  if (!set) {
    set = new Set();
    eventIdsByEvent.set(event, set);
  }
  set.add(eventId);
  return eventId;
}

function unlistenEvent(event: string, eventId: number): void {
  listenersByEventId.delete(eventId);
  eventIdsByEvent.get(event)?.delete(eventId);
}

function fireEvent(event: string, payload: unknown): void {
  const ids = eventIdsByEvent.get(event);
  if (!ids) return;
  for (const eventId of [...ids]) {
    const listener = listenersByEventId.get(eventId);
    if (!listener) continue;
    const entry = callbacks.get(listener.handlerId);
    if (!entry) continue;
    try {
      entry.fn({ event, id: eventId, payload });
    } catch (err) {
      console.error(`[mygo-tauri] listener for ${event} threw`, err);
    }
    if (entry.once) {
      unregisterCallback(listener.handlerId);
      unlistenEvent(event, eventId);
    }
  }
}

// ---- helpers ----------------------------------------------------------------

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function dialogPath(args: InvokeArgs): string {
  const options = (args?.options ?? {}) as Record<string, unknown>;
  return str(options.defaultPath ?? args?.defaultPath);
}

function dialogExtensions(args: InvokeArgs): string[] {
  const options = (args?.options ?? {}) as Record<string, unknown>;
  const filters = Array.isArray(options.filters) ? options.filters : [];
  const extensions: string[] = [];
  for (const filter of filters) {
    const list = Array.isArray((filter as { extensions?: unknown }).extensions)
      ? ((filter as { extensions: unknown[] }).extensions)
      : [];
    for (const ext of list) {
      if (typeof ext === "string" && ext !== "*") extensions.push(ext);
    }
  }
  return extensions;
}

// ---- command dispatch -------------------------------------------------------

async function dispatch(cmd: string, args: InvokeArgs): Promise<unknown> {
  switch (cmd) {
    // --- event plugin ---
    case "plugin:event|listen": {
      const event = str(args?.event);
      const handlerId = num(args?.handler);
      return listenEvent(event, handlerId);
    }
    case "plugin:event|unlisten": {
      unlistenEvent(str(args?.event), num(args?.eventId));
      return null;
    }
    case "plugin:event|emit":
    case "plugin:event|emit_to": {
      fireEvent(str(args?.event), args?.payload);
      return null;
    }

    // --- window plugin ---
    case "plugin:window|minimize":
      await Desktop.minimizeWindow();
      return null;
    case "plugin:window|unminimize":
      return null;
    case "plugin:window|toggle_maximize":
      await Desktop.toggleMaximizeWindow();
      return null;
    case "plugin:window|maximize":
      if (!(await Desktop.isMaximized())) await Desktop.toggleMaximizeWindow();
      return null;
    case "plugin:window|unmaximize":
      if (await Desktop.isMaximized()) await Desktop.toggleMaximizeWindow();
      return null;
    case "plugin:window|close":
    case "plugin:window|destroy":
      await Desktop.closeWindow();
      return null;
    case "plugin:window|show":
    case "plugin:window|hide":
    case "plugin:window|set_focus":
    case "plugin:window|set_always_on_top":
    case "plugin:window|set_background_color":
    case "plugin:window|request_user_attention":
      return null;
    case "plugin:window|start_dragging":
      // Dragging is handled by CSS `--app-region: drag` on drag regions.
      return null;
    case "plugin:window|is_maximized":
      return Desktop.isMaximized();
    case "plugin:window|is_fullscreen":
      return Desktop.isFullscreen();
    case "plugin:window|is_minimized":
    case "plugin:window|is_focused":
    case "plugin:window|is_visible":
      return true;
    case "plugin:window|is_decorated":
      return false;
    case "plugin:window|is_resizable":
    case "plugin:window|is_maximizable":
    case "plugin:window|is_minimizable":
    case "plugin:window|is_closable":
      return true;
    case "plugin:window|title":
      return "Tolaria";
    case "plugin:window|set_title":
      await Desktop.setTitle(str(args?.title));
      return null;
    case "plugin:window|theme":
      return matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    case "plugin:window|scale_factor":
      return window.devicePixelRatio || 1;
    case "plugin:window|inner_size":
    case "plugin:window|outer_size":
      return { width: window.innerWidth, height: window.innerHeight };
    case "plugin:window|inner_position":
    case "plugin:window|outer_position":
      return { x: 0, y: 0 };
    case "plugin:window|activity_name":
    case "plugin:window|scene_identifier":
      return null;
    case "plugin:window|get_all_windows":
      return ["main"];
    case "plugin:window|available_monitors":
      return [];
    case "plugin:window|current_monitor":
      return null;

    // --- webview plugin ---
    case "plugin:webview|webview_close":
      await Desktop.closeWindow();
      return null;
    case "plugin:webview|webview_size":
      return { width: window.innerWidth, height: window.innerHeight };
    case "plugin:webview|webview_position":
      return { x: 0, y: 0 };
    case "plugin:webview|get_all_webviews":
      return ["main"];
    case "plugin:webview|create_webview":
    case "plugin:webview|set_webview_size":
    case "plugin:webview|set_webview_position":
    case "plugin:webview|set_webview_focus":
    case "plugin:webview|set_webview_auto_resize":
    case "plugin:webview|webview_hide":
      // Independent note/AI/vault windows are not created in the shell phase.
      return null;

    // --- dialog plugin ---
    case "plugin:dialog|open": {
      const options = (args?.options ?? {}) as Record<string, unknown>;
      if (options.directory) {
        const path = await Desktop.pickFolder(str(options.title), dialogPath(args));
        return path ? (options.multiple ? [path] : path) : null;
      }
      const picked = await Desktop.pickFiles(str(options.title), dialogExtensions(args), Boolean(options.multiple));
      if (picked.length === 0) return null;
      return options.multiple ? picked : picked[0];
    }
    case "plugin:dialog|save": {
      const options = (args?.options ?? {}) as Record<string, unknown>;
      const path = await Desktop.saveFile(
        str(options.title),
        str(options.defaultPath).split(/[\\/]/).pop() ?? "",
        str(options.defaultPath),
        dialogExtensions(args),
      );
      return path || null;
    }
    case "plugin:dialog|message":
    case "plugin:dialog|ask":
    case "plugin:dialog|confirm":
      return true;

    // --- opener plugin ---
    case "plugin:opener|open_url":
    case "plugin:opener|open_path": {
      const target = str(args?.url ?? args?.path ?? args?.uri);
      if (cmd.endsWith("open_url")) {
        await Desktop.openUrl(target);
      } else {
        await Desktop.openPath(target);
      }
      return null;
    }

    // --- process plugin ---
    case "plugin:process|restart":
      await Desktop.relaunchApp();
      return null;
    case "plugin:process|exit":
      await Desktop.requestExit();
      return null;

    // --- clipboard commands (Tolaria custom commands) ---
    case "copy_text_to_clipboard":
      await Desktop.writeTextToClipboard(str(args?.text ?? args?.content));
      return null;
    case "read_text_from_clipboard":
      return Desktop.readTextFromClipboard();

    // --- file manager / shell business helpers implemented natively ---
    case "reveal_path_in_file_manager":
      await Desktop.revealInFolder(str(args?.path));
      return null;
    case "open_vault_file_external":
      await Desktop.openPath(str(args?.path));
      return null;

    // --- read-only business commands (Phase 3, real Go Vaults service) ---
    case "get_settings":
      return Vaults.getSettings();
    case "save_settings":
      return Vaults.saveSettings(args?.settings as never);
    case "load_vault_list":
      return Vaults.loadVaultList();
    case "save_vault_list":
      return Vaults.saveVaultList(args?.list as never);
    case "list_vault":
    case "reload_vault":
      return Vaults.listVault(str(args?.path));
    case "read_vault_snapshot":
      return Vaults.readVaultSnapshot(str(args?.path));
    case "list_vault_folders":
      return Vaults.listVaultFolders(str(args?.path));
    case "get_note_content":
      return Vaults.getNoteContent(str(args?.path), str(args?.vaultPath));
    case "check_vault_exists":
      return Vaults.checkVaultExists(str(args?.path));
    case "get_default_vault_path":
      return Vaults.getDefaultVaultPath();
    case "search_vault":
      return Vaults.searchVault(
        str(args?.vaultPath),
        str(args?.query),
        num(args?.limit, 20),
        Boolean(args?.excludeFrontmatter),
      );
    case "list_views":
      return Vaults.listViews(str(args?.vaultPath));

    // --- note-write commands (Phase 4, real Go Vaults service) ---
    case "save_note_content":
      await Vaults.saveNoteContent(
        { path: str(args?.path), content: str(args?.content) },
        str(args?.vaultPath),
      );
      return null;
    case "create_note_content":
      await Vaults.createNoteContent(
        { path: str(args?.path), content: str(args?.content) },
        str(args?.vaultPath),
      );
      return null;
    case "batch_delete_notes":
    case "batch_delete_notes_async":
      return Vaults.batchDeleteNotes(
        Array.isArray(args?.paths) ? (args?.paths as string[]) : [],
      );
    case "delete_note":
      return Vaults.batchDeleteNotes([str(args?.path)]).then(() => str(args?.path));
    case "rename_note":
      return Vaults.renameNote(
        str(args?.vaultPath),
        str(args?.oldPath),
        str(args?.newTitle),
        args?.oldTitle == null ? "" : str(args?.oldTitle),
      );
    case "rename_note_filename":
      return Vaults.renameNoteFilename(
        str(args?.vaultPath),
        str(args?.oldPath),
        str(args?.newFilenameStem),
      );
    case "move_note_to_folder":
      return Vaults.moveNoteToFolder(
        str(args?.vaultPath),
        str(args?.oldPath),
        str(args?.folderPath),
      );
    case "rename_vault_folder":
      return Vaults.renameVaultFolder(
        str(args?.vaultPath),
        str(args?.folderPath),
        str(args?.newName),
      );
    case "delete_vault_folder":
      return Vaults.deleteVaultFolder(str(args?.vaultPath), str(args?.folderPath));
    case "create_vault_folder":
      return Vaults.createVaultFolder(
        str(args?.vaultPath),
        str(args?.folderName),
        str(args?.parentPath),
      );
    case "save_image":
      return Vaults.saveImage(str(args?.vaultPath), str(args?.filename), str(args?.data));
    case "reload_vault_entry":
      return Vaults.reloadVaultEntry(str(args?.path), str(args?.vaultPath));
    case "start_vault_watcher":
      await Vaults.startVaultWatcher(str(args?.path));
      return null;
    case "stop_vault_watcher":
      await Vaults.stopVaultWatcher();
      return null;

    default:
      return delegateToMock(cmd, args);
  }
}

/**
 * Business commands fall back to the browser mock during the shell phase so the
 * preview renders with the demo vault. Each one is replaced by a real MyGo
 * binding in the business-migration phases.
 */
async function delegateToMock<T = unknown>(cmd: string, args: InvokeArgs): Promise<T> {
  const { mockInvoke } = await import("../../mock-tauri");
  return mockInvoke<T>(cmd, args);
}

// ---- install ----------------------------------------------------------------

function install(): void {
  if (!isMyGo()) return;
  const global = globalThis as unknown as Record<string, unknown>;
  if (global.__TAURI_INTERNALS__) return;

  const internals: TauriInternals = {
    invoke: <T>(cmd: string, args?: InvokeArgs) => dispatch(cmd, args) as Promise<T>,
    transformCallback,
    unregisterCallback,
    convertFileSrc: (path: string, protocol = "asset") => {
      if (/^(https?|data|blob|file):/i.test(path)) return path;
      if (protocol === "asset") return `file:///${path.replace(/\\/g, "/")}`;
      return path;
    },
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { label: "main" },
    },
    callbacks: {},
  };

  // Tauri evals `window.__TAURI_INTERNALS__.callbacks[id](payload)` from Rust.
  internals.callbacks = new Proxy({} as Record<number, CallbackFn>, {
    get(_target, prop) {
      const id = Number(prop);
      return callbacks.get(id)?.fn;
    },
  });

  global.__TAURI_INTERNALS__ = internals;

  // Some modules read `window.__TAURI__` (the `withGlobalTauri` namespace).
  global.__TAURI__ = {
    core: { invoke: internals.invoke, transformCallback, convertFileSrc: internals.convertFileSrc },
  };

  const eventInternals = {
    unregisterListener: (event: string, eventId: number) => unlistenEvent(event, eventId),
  };
  global.__TAURI_EVENT_PLUGIN_INTERNALS__ = eventInternals;

  // Bridge the Go close/exit handshake. Tolaria autosaves, so approve at once;
  // a real unsaved-changes guard replaces this when the editor is migrated.
  events.desktopCloseRequested.on(() => {
    void Desktop.approveClose();
  });
  events.appExitRequested.on(() => {
    void Desktop.requestExit();
  });

  // The Go vault watcher emits `vault-changed` on the mygo event bus; relay it
  // into the Tauri event bus so useVaultWatcher's listen() receives it.
  events.vaultChanged.on((payload) => {
    fireEvent("vault-changed", payload);
  });
}

install();
