import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { QuickOpenPalette } from "./QuickOpenPalette";

it("renders a borderless search field with no focus ring offset", () => {
	render(
		<QuickOpenPalette open entries={[]} onSelect={vi.fn()} onClose={vi.fn()} />,
	);

	const input = screen.getByPlaceholderText("Search notes...");
	// The design spec removes redundant dividers: the search field no longer
	// carries a bottom border, and the focus ring stays flush (no offset).
	expect(input).toHaveClass("border-0", "focus-visible:ring-0");
	expect(input).not.toHaveClass("border-b");
});
