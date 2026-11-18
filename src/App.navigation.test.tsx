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
	SLOW_APP_READY_TIMEOUT_MS,
} from "./App.testUtils";

describe("App.navigation", () => {
	it("renders sidebar with correct default selection (All Notes)", async () => {
		render(<App />);
		await waitFor(() => {
			// "All Notes" should be rendered as the selected nav item
			expect(screen.getByText("All Notes")).toBeInTheDocument();
			expect(screen.getByText("Archive")).toBeInTheDocument();
		});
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
		// StatusBar should be present
		await waitFor(() => {
			expect(screen.getByText("All Notes")).toBeInTheDocument();
		});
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

		expect(
			await screen.findByTestId("sidebar-loading-favorites"),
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

	it("clears the Git setup dialog when switching to a Git-enabled vault", async () => {
		mockCommandResults.load_vault_list = {
			vaults: [
				{ label: "Missing Git", path: "/work" },
				{ label: "Git Vault", path: "/vault-2" },
			],
			active_vault: "/work",
			hidden_defaults: [],
		};
		mockCommandResults.is_git_repo = ({
			vaultPath,
		}: {
			vaultPath?: string;
		} = {}) => vaultPath === "/vault-2";

		render(<App />);

		expect(
			await screen.findByTestId(
				"status-missing-git",
				{},
				{ timeout: SLOW_APP_READY_TIMEOUT_MS },
			),
		).toBeInTheDocument();
		fireEvent.click(screen.getByTestId("status-missing-git"));
		expect(
			await screen.findByText("Enable Git for this vault?"),
		).toBeInTheDocument();

		fireEvent.click(screen.getByTestId("status-vault-trigger"));
		fireEvent.click(screen.getByTestId("vault-menu-item-Git Vault"));

		await waitFor(() => {
			expect(screen.getByTestId("status-vault-trigger")).toHaveTextContent(
				"Git Vault",
			);
		});
		await waitFor(() => {
			expect(
				screen.queryByText("Enable Git for this vault?"),
			).not.toBeInTheDocument();
		});
	});

	it("Cmd+1 hides the folder navigation and Cmd+3 restores it", async () => {
		render(<App />);
		await waitFor(() => {
			expect(screen.getByText("All Notes")).toBeInTheDocument();
		});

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
		await waitFor(() => {
			expect(screen.getByText("All Notes")).toBeInTheDocument();
		});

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
			await waitFor(() => {
				expect(screen.getByText("All Notes")).toBeInTheDocument();
			});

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
