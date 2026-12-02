import "./App.testUtils";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import {
	createMockUpdaterResult,
	createSettings,
	mockCommandResults,
	render,
} from "./App.testUtils";
import { useUpdater } from "./hooks/useUpdater";

async function waitForAppShell() {
	await waitFor(() => {
		expect(screen.getByTestId("editor-search-trigger")).toBeInTheDocument();
		expect(typeof window.__laputaTest?.dispatchBrowserMenuCommand).toBe(
			"function",
		);
	});
}

describe("App.integrations", () => {
	it("does not render an update control in the status bar", async () => {
		const checkForUpdates = vi.fn(async () => ({ kind: "up-to-date" as const }));
		vi.mocked(useUpdater).mockReturnValue(createMockUpdaterResult(checkForUpdates));

		render(<App />);
		await waitForAppShell();

		expect(screen.queryByTestId("status-build-number")).not.toBeInTheDocument();
		expect(checkForUpdates).not.toHaveBeenCalled();
		expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
	});

	it("ignores the update-check menu command", async () => {
		render(<App />);
		await waitForAppShell();

		await act(async () => {
			window.__laputaTest?.dispatchBrowserMenuCommand?.(
				"app-check-for-updates",
			);
		});

		await waitFor(() => {
			expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
			expect(
				screen.queryByText("No newer stable update is available right now"),
			).not.toBeInTheDocument();
			expect(screen.queryByText("Checking for updates...")).not.toBeInTheDocument();
		});
	});

	it("does not open the external AI setup dialog from the MCP menu command", async () => {
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};
		mockCommandResults.check_mcp_status = "installed";

		render(<App />);
		await waitForAppShell();

		await act(async () => {
			window.__laputaTest?.dispatchBrowserMenuCommand?.("vault-install-mcp");
		});

		await waitFor(() => {
			expect(screen.queryByTestId("mcp-setup-dialog")).not.toBeInTheDocument();
			expect(
				screen.queryByText("Manage External AI Tools"),
			).not.toBeInTheDocument();
		});
	});

	it("does not open AI chat or expose an agent composer from the keyboard shortcut", async () => {
		mockCommandResults.get_settings = createSettings({
			auto_advance_inbox_after_organize: null,
			default_ai_agent: "codex",
		});
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};

		render(<App />);
		await waitForAppShell();

		fireEvent.keyDown(window, {
			key: "l",
			code: "KeyL",
			metaKey: true,
			shiftKey: true,
		});

		await waitFor(() => {
			expect(screen.queryByTestId("agent-input")).not.toBeInTheDocument();
			expect(screen.queryByTestId("ai-workspace")).not.toBeInTheDocument();
			expect(
				screen.queryByTestId("ai-workspace-floating-button"),
			).not.toBeInTheDocument();
		});
	});
});
