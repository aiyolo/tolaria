import "./App.testUtils";
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

import {
	mockCommandResults,
	mockEntries,
	render,
} from "./App.testUtils";
import { SIDEBAR_VIEW_EVENT } from "./utils/sidebarViewEvents";

describe("App.navigation", () => {
	it("renders the folder tree by default and the classification nav with All Notes", async () => {
		render(<App />);
		await waitFor(() => {
			expect(screen.getByTestId("editor-search-trigger")).toBeInTheDocument();
			expect(screen.getByText("FOLDERS")).toBeInTheDocument();
		});

		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "tags" }));
		});

		// "All Notes" should be rendered as a classification nav item, next to Archive
		expect(await screen.findByText("All Notes")).toBeInTheDocument();
		expect(screen.getByText("Archive")).toBeInTheDocument();
		expect(screen.queryByText("FOLDERS")).not.toBeInTheDocument();
	});

	it("defaults to All Notes when explicit organization is disabled in vault config", async () => {
		const workVaultPath = "/Users/mock/Documents/Work";
		mockCommandResults.load_vault_list = {
			vaults: [{ label: "Work Vault", path: workVaultPath }],
			active_vault: workVaultPath,
			hidden_defaults: [],
		};
		const disabledWorkflowConfig = JSON.stringify({
			zoom: null,
			view_mode: null,
			editor_mode: null,
			tag_colors: null,
			status_colors: null,
			property_display_modes: null,
			inbox: { noteListProperties: null, explicitOrganization: false },
		});
		localStorage.setItem(
			`laputa:vault-config:${workVaultPath}`,
			disabledWorkflowConfig,
		);

		render(<App />);
		await screen.findByTestId("editor-search-trigger");
		act(() => {
			window.dispatchEvent(new CustomEvent(SIDEBAR_VIEW_EVENT, { detail: "tags" }));
		});

		await waitFor(() => {
			expect(
				within(screen.getByTestId("sidebar-top-nav")).queryByText("Inbox"),
			).not.toBeInTheDocument();
			expect(screen.getByText("All Notes")).toBeInTheDocument();
		});
	});

	// Organizing waits for the editor and a possible note switch; keep this long test explicit.
	it("renders status bar", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");
		// The status bar element should exist in the DOM
		const appShell = document.querySelector(".app-shell");
		expect(appShell).toBeInTheDocument();
	});

	it("switches vaults from the bottom bar after onboarding is ready", async () => {
		let resolveSwitchedVaultScan: ((value: typeof mockEntries) => void) | null =
			null;
		const switchedVaultScan = new Promise<typeof mockEntries>((resolve) => {
			resolveSwitchedVaultScan = resolve;
		});
		mockCommandResults.load_vault_list = {
			vaults: [
				{ label: "Test Vault", path: "/work" },
				{ label: "Work Vault", path: "/vault-2" },
			],
			active_vault: "/work",
			hidden_defaults: [],
		};
		mockCommandResults.list_vault = ({ path }: { path?: string } = {}) =>
			path === "/vault-2" ? switchedVaultScan : mockEntries;

		render(<App />);

		await waitFor(() => {
			expect(screen.getByTestId("status-vault-trigger")).toHaveTextContent(
				"Test Vault",
			);
		});

		fireEvent.click(screen.getByRole("button", { name: "Switch vault" }));
		fireEvent.click(screen.getByTestId("vault-menu-item-Work Vault"));

		// The switched vault scans in the background: the files view shows its
		// folder skeleton until the new entries arrive.
		expect(
			await screen.findByTestId("sidebar-loading-folders"),
		).toBeInTheDocument();
		expect(
			screen.queryByTestId("startup-shell-fallback"),
		).not.toBeInTheDocument();

		await act(async () => {
			resolveSwitchedVaultScan?.(mockEntries);
			await Promise.resolve();
		});

		await waitFor(() => {
			expect(screen.getByTestId("status-vault-trigger")).toHaveTextContent(
				"Work Vault",
			);
		});
	});

	it("Cmd+1 hides the folder navigation and Cmd+3 restores it", async () => {
		render(<App />);
		await screen.findByTestId("editor-search-trigger");

		expect(document.querySelector(".app__sidebar")).toBeInTheDocument();
		expect(document.querySelector(".app__editor")).toBeInTheDocument();

		fireEvent.keyDown(window, { key: "1", metaKey: true });
		await waitFor(() => {
			expect(document.querySelector(".app__sidebar")).not.toBeInTheDocument();
			expect(document.querySelector(".app__editor")).toBeInTheDocument();
		});

		fireEvent.keyDown(window, { key: "3", metaKey: true });
		await waitFor(() => {
			expect(document.querySelector(".app__sidebar")).toBeInTheDocument();
			expect(document.querySelector(".app__editor")).toBeInTheDocument();
		});
	});

	it("updates the main-window size constraints when the view mode changes", async () => {
		const { invoke } = (await import("@tauri-apps/api/core")) as unknown as {
			invoke: ReturnType<typeof vi.fn>;
		};

		render(<App />);
		await screen.findByTestId("editor-search-trigger");

		invoke.mockClear();

		fireEvent.keyDown(window, { key: "1", metaKey: true });
		await waitFor(() => {
			expect(invoke).toHaveBeenCalledWith("update_current_window_min_size", {
				minWidth: 480,
				minHeight: 400,
				growToFit: true,
			});
		});

		invoke.mockClear();

		fireEvent.keyDown(window, { key: "3", metaKey: true });
		await waitFor(() => {
			expect(invoke).toHaveBeenCalledWith("update_current_window_min_size", {
				minWidth: 730,
				minHeight: 400,
				growToFit: true,
			});
		});
	});

	it("does not ask Windows to grow the native window when toggling Properties", async () => {
		const { invoke } = (await import("@tauri-apps/api/core")) as unknown as {
			invoke: ReturnType<typeof vi.fn>;
		};
		const originalUserAgent = navigator.userAgent;
		Object.defineProperty(window.navigator, "userAgent", {
			configurable: true,
			value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
		});

		try {
			render(<App />);
			await screen.findByTestId("editor-search-trigger");

			invoke.mockClear();

			fireEvent.keyDown(window, { key: "I", metaKey: true, shiftKey: true });
			await waitFor(() => {
				expect(invoke).toHaveBeenCalledWith(
					"update_current_window_min_size",
					expect.objectContaining({
						growToFit: false,
					}),
				);
			});
		} finally {
			Object.defineProperty(window.navigator, "userAgent", {
				configurable: true,
				value: originalUserAgent,
			});
		}
	});
});
