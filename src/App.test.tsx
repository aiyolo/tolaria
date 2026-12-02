import "./App.testUtils";
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createAgent } from "@ui-sdk/react/agent";
import App from "./App";
import {
	mockAllContent,
	mockCommandResults,
	mockEntries,
	render,
	SLOW_APP_READY_TIMEOUT_MS,
} from "./App.testUtils";
import { APP_COMMAND_EVENT_NAME } from "./hooks/appCommandDispatcher";
import { SIDEBAR_VIEW_EVENT } from "./utils/sidebarViewEvents";
import { formatShortcutDisplay } from "./hooks/appCommandCatalog";
import { stubPhoneMedia } from "./test-utils/phoneLayout";
import type { ViewDefinition, ViewFile } from "./types";

// jsdom has no Web Animations API; ui-sdk Tabs calls getAnimations when a
// panel is switched, so report no running animations in this test file.
if (typeof Element.prototype.getAnimations !== "function") {
	Object.defineProperty(Element.prototype, "getAnimations", {
		configurable: true,
		value: () => [],
	});
}

describe("App", () => {
	it("restores the sidebar from the title bar and keeps the view controls inside it", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");
		act(() => {
			window.dispatchEvent(new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: "view-editor-only" }));
		});
		await waitFor(() => expect(document.querySelector(".app__sidebar")).not.toBeInTheDocument());
		const titlebar = screen.getByTestId("editor-titlebar");
		fireEvent.click(within(titlebar).getByRole("button", { name: "Expand sidebar" }));
		const sidebar = await screen.findByRole("complementary");
		const tagToggle = within(sidebar).getByRole("button", { name: "Tags" });
		await act(async () => {
			fireEvent.click(tagToggle);
		});
		expect(await screen.findByText("All Notes")).toBeInTheDocument();
		expect(document.body.dataset.sidebarView).toBe("tags");
		expect(screen.queryByTestId("activity-bar")).not.toBeInTheDocument();
	});
	it("opens the unified search in a centered dialog from the title bar", async () => {
		render(<App />);
		const titlebar = await screen.findByTestId("editor-titlebar");
		expect(within(titlebar).getByRole("button", { name: "Search in all notes..." })).toBeInTheDocument();
		const agent = createAgent();
		const search = agent.snapshot().find((entry) => entry.label === "Search in all notes..." && !entry.offPage);
		expect(search?.actions).toContain("press");
		await act(async () => {
			const result = await agent.act({ steps: [{ ref: "Search in all notes...", action: "press" }] });
			expect(result.ok).toBe(true);
		});
		const dialog = await screen.findByRole("dialog", { name: "Search in all notes..." });
		expect(within(dialog).getByPlaceholderText("Search in all notes...")).toBeInTheDocument();
		// Titles and body text are searched, with the scope and type filters available.
		expect(within(dialog).getByText("Titles")).toBeInTheDocument();
		expect(within(dialog).getByTestId("search-type-filter")).toBeInTheDocument();
		expect(screen.queryByTestId("sidebar-search-panel")).not.toBeInTheDocument();
		expect(document.querySelector(".fixed")).not.toBeNull();
	});

	it("keeps folders and classifications in separate sidebar views", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");
		expect(screen.getByText("FOLDERS")).toBeInTheDocument();
		expect(screen.queryByText("All Notes")).not.toBeInTheDocument();
		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "tags" }));
		});
		expect(await screen.findByText("All Notes")).toBeInTheDocument();
		expect(screen.queryByText("FOLDERS")).not.toBeInTheDocument();
		expect(document.body.dataset.sidebarView).toBe("tags");
		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "files" }));
		});
		expect(await screen.findByText("FOLDERS")).toBeInTheDocument();
		expect(screen.queryByText("All Notes")).not.toBeInTheDocument();
	});

	it("switches the sidebar between files and search from titlebar view events", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");

		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "search" }));
		});

		expect(await screen.findByTestId("sidebar-search-panel")).toBeInTheDocument();
		expect(document.body.dataset.sidebarView).toBe("search");

		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "files" }));
		});

		expect(await screen.findByTestId("editor-search-trigger")).toBeInTheDocument();
		expect(document.body.dataset.sidebarView).toBe("files");
	});

	it("toggles the sidebar from the titlebar command event", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");
		expect(document.querySelector(".app__sidebar")).toBeInTheDocument();

		act(() => {
			window.dispatchEvent(
				new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: "view-editor-only" }),
			);
		});
		await waitFor(() => {
			expect(document.querySelector(".app__sidebar")).not.toBeInTheDocument();
		});

		act(() => {
			window.dispatchEvent(
				new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: "view-all" }),
			);
		});
		await waitFor(() => {
			expect(document.querySelector(".app__sidebar")).toBeInTheDocument();
		});
	});

	it("keeps the vault switcher in the sidebar header across views and in the title bar when collapsed", async () => {
		render(<App />);
		const trigger = await screen.findByRole("button", { name: "Switch vault" });
		expect(trigger).toHaveTextContent("Test Vault");
		expect(screen.getByTestId("sidebar-header")).toContainElement(trigger);
		expect(screen.queryByTestId("status-bar")).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Search" }));
		expect(screen.getByRole("button", { name: "Switch vault" })).toBe(trigger);
		act(() => {
			window.dispatchEvent(new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: "view-editor-only" }));
		});
		await waitFor(() => {
			expect(screen.getByTestId("editor-titlebar")).toContainElement(screen.getByRole("button", { name: "Switch vault" }));
			expect(screen.getByTestId("editor-titlebar")).toContainElement(screen.getByTestId("status-settings"));
		});
	});

	it("keeps vault switching and settings above the phone web layout", async () => {
		vi.stubEnv("VITE_TOLARIA_WEB_BUILD", "true");
		stubPhoneMedia(true);
		try {
			render(<App />);
			const trigger = await screen.findByRole("button", { name: "Switch vault" });
			const toolbar = screen.getByTestId("workspace-status-controls");
			expect(toolbar).toContainElement(trigger);
			expect(toolbar).toContainElement(screen.getByTestId("status-settings"));
		} finally {
			vi.unstubAllGlobals();
			vi.unstubAllEnvs();
		}
	});

	it("renders the four-panel layout", async () => {
		render(<App />);
		expect(
			await screen.findByTestId("editor-search-trigger", {}, { timeout: 5000 }),
		).toBeInTheDocument();
	});

	it("publishes the sidebar edge so overlays can align the pane divider", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");
		expect(document.body.dataset.sidebarRight).toBe("250");
		expect(
			document.body.style.getPropertyValue("--pane-divider-left"),
		).toBe("250px");
		expect(document.body.style.getPropertyValue("--pane-split-x")).toBe(
			"250px",
		);
	});

	it("creates custom views with a portable fallback filename for symbol-only names", async () => {
		const savedViews: ViewFile[] = [];
		const saveView = vi.fn(
			({
				filename,
				definition,
			}: {
				filename: string;
				definition: ViewDefinition;
			}) => {
				if (filename === ".yml") throw new Error("Invalid view filename");
				savedViews.push({ filename, definition });
				return null;
			},
		);
		mockCommandResults.save_view_cmd = saveView;
		mockCommandResults.list_views = () => savedViews;
		mockCommandResults.reload_vault = mockEntries;

		render(<App />);

		await screen.findByTestId("editor-search-trigger");
		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "tags" }));
		});
		fireEvent.click(
			await screen.findByRole("button", { name: "Create view" }),
		);
		const dialog = await screen.findByRole("dialog");
		fireEvent.change(
			within(dialog).getByPlaceholderText(/Active Projects|Reading List/i),
			{
				target: { value: "🚀" },
			},
		);
		fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

		await waitFor(() => {
			expect(saveView).toHaveBeenCalledWith(
				expect.objectContaining({
					filename: "view.yml",
					definition: expect.objectContaining({ name: "🚀" }),
				}),
			);
		});
	}, 10000);

	it("loads the vault and keeps the folder-and-editor workspace ready", async () => {
		render(<App />);
		await waitFor(
			() => {
				expect(screen.getByTestId("editor-search-trigger")).toBeInTheDocument();
				expect(document.querySelector(".app__sidebar")).toBeInTheDocument();
				expect(document.querySelector(".app__editor")).toBeInTheDocument();
			},
			{ timeout: SLOW_APP_READY_TIMEOUT_MS },
		);
	});

	it("keeps one startup shell visible while the initial vault note scan is pending", async () => {
		let resolveListVault: ((value: typeof mockEntries) => void) | null = null;
		const listVaultPromise = new Promise<typeof mockEntries>((resolve) => {
			resolveListVault = resolve;
		});
		mockCommandResults.list_vault = () => listVaultPromise;

		render(<App />);

		expect(
			await screen.findByTestId(
				"startup-shell-fallback",
				{},
				{ timeout: 5000 },
			),
		).toBeInTheDocument();
		expect(
			screen.queryByTestId("sidebar-loading-favorites"),
		).not.toBeInTheDocument();
		expect(
			screen.queryByTestId("status-vault-reloading"),
		).not.toBeInTheDocument();

		await act(async () => {
			resolveListVault?.(mockEntries);
			await Promise.resolve();
		});

		await waitFor(() => {
			expect(
				screen.queryByTestId("startup-shell-fallback"),
			).not.toBeInTheDocument();
			expect(screen.getByTestId("editor-search-trigger")).toBeInTheDocument();
		});
	});

	it("shows empty state in editor when no note is selected", async () => {
		render(<App />);
		await waitFor(() => {
			expect(
				screen.getByText("Select a note to start editing"),
			).toBeInTheDocument();
		});
	});

	// The note window loads the editor chunk asynchronously; keep this long test explicit.
	it(
		"opens a note window after loading the active vault graph",
		async () => {
			const listVault = vi.fn(() => mockEntries);
			const reloadVaultEntry = vi.fn(
				({ path }: { path: string }) =>
					mockEntries.find((entry) => entry.path === path) ?? null,
			);
			const getNoteContent = vi.fn(
				({ path }: { path: string }) =>
					new Map(Object.entries(mockAllContent)).get(path) ?? "",
			);
			mockCommandResults.list_vault = listVault;
			mockCommandResults.reload_vault_entry = reloadVaultEntry;
			mockCommandResults.get_note_content = getNoteContent;
			window.history.replaceState(
				{},
				"",
				"/?window=note&path=%2Fvault%2Fproject%2Ftest.md&vault=%2Fvault&title=Test+Project",
			);

			render(<App />);

			await waitFor(() => expect(reloadVaultEntry).toHaveBeenCalled());
			expect(reloadVaultEntry).toHaveBeenCalledWith({
				path: "/vault/project/test.md",
				vaultPath: "/vault",
			});
			await waitFor(() => expect(getNoteContent).toHaveBeenCalled());
			expect(getNoteContent).toHaveBeenCalledWith({
				path: "/vault/project/test.md",
				vaultPath: "/vault",
			});
			await waitFor(() =>
				expect(window.__laputaTest?.activeTabPath).toBe(
					"/vault/project/test.md",
				),
			);
			expect(
				await screen.findByTestId(
					"blocknote-view",
					{},
					{ timeout: SLOW_APP_READY_TIMEOUT_MS * 2 },
				),
			).toHaveAttribute("data-editable", "true");
			expect(listVault).toHaveBeenCalled();
		},
		SLOW_APP_READY_TIMEOUT_MS * 3,
	);

	it("shows keyboard shortcut hints", async () => {
		const quickOpenHint = formatShortcutDisplay({ display: "⌘P / ⌘O" });
		const newNoteHint = formatShortcutDisplay({ display: "⌘N" });
		const { container } = render(<App />);
		await screen.findByText("Select a note to start editing");

		await waitFor(() => {
			const visibleText = container.textContent ?? "";
			expect(visibleText).toContain(`${quickOpenHint} to search`);
			expect(visibleText).toContain(`${newNoteHint} to create`);
		});
	});

	it("registers keyboard shortcuts without error", async () => {
		render(<App />);
		await waitFor(() => {
			expect(screen.getByTestId("editor-search-trigger")).toBeInTheDocument();
		});

		// Cmd+S with no pending changes shows "Nothing to save"
		fireEvent.keyDown(window, { key: "s", metaKey: true });
		await waitFor(() => {
			expect(screen.getByText("Nothing to save")).toBeInTheDocument();
		});
	});

	it("opens the unified search dialog from Cmd+F while no note is open", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");

		// Nothing is open to find inside, so the chord searches the vault instead.
		fireEvent.keyDown(window, { key: "f", code: "KeyF", metaKey: true });

		expect(
			await screen.findByRole("dialog", { name: "Search in all notes..." }),
		).toBeInTheDocument();
		await waitFor(() => {
			expect(screen.getByPlaceholderText("Search in all notes...")).toHaveFocus();
		});
	});

	it("persists a Cmd+N note before opening it in the editor", async () => {
		const dateNow = vi.spyOn(Date, "now").mockReturnValue(1700000000000);
		let resolveSave!: () => void;
		const saveNoteContent = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					resolveSave = resolve;
				}),
		);
		mockCommandResults.save_note_content = saveNoteContent;

		try {
			render(<App />);
			await screen.findByTestId("editor-search-trigger");

			fireEvent.keyDown(window, { key: "n", code: "KeyN", metaKey: true });

			await waitFor(() => {
				expect(saveNoteContent).toHaveBeenCalledWith({
					path: "/vault/untitled-note-1700000000.md",
					content: "---\ntype: Note\n---\n\n# \n\n",
					vaultPath: "/vault",
				});
			});
			expect(window.__laputaTest?.activeTabPath).not.toBe(
				"/vault/untitled-note-1700000000.md",
			);

			await act(async () => {
				resolveSave();
				await Promise.resolve();
			});

			await waitFor(() => {
				expect(window.__laputaTest?.activeTabPath).toBe(
					"/vault/untitled-note-1700000000.md",
				);
			});
			expect(window.__laputaTest?.activeTabPath).toBe(
				"/vault/untitled-note-1700000000.md",
			);
		} finally {
			dateNow.mockRestore();
		}
	});
});
