import { Plus } from "@phosphor-icons/react";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { NoteSearchResult } from "../hooks/useNoteSearch";
import type { AppLocale } from "../lib/i18n";
import { translate } from "../lib/i18n";
import {
	detectIntentionalMouseMovement,
	type MouseMovementSnapshot,
} from "../utils/mouseMovement";
import type { VaultEntry } from "../types";
import { NoteTitleIcon } from "./NoteTitleIcon";
import { WorkspaceInitialsBadge } from "./WorkspaceInitialsBadge";

interface QuickOpenPalettePanelProps {
	inputRef: React.RefObject<HTMLInputElement | null>;
	query: string;
	locale: AppLocale;
	results: NoteSearchResult[];
	selectedIndex: number;
	isLoading: boolean;
	onQueryChange: (query: string) => void;
	onSelect: (entry: VaultEntry) => void;
	onSelectedIndexChange: (index: number) => void;
	createAction: {
		canCreate: boolean;
		title: string;
		onCreate: () => void | Promise<void>;
		disabled: boolean;
	};
}

interface QuickOpenPaletteDialogProps {
	onClose: () => void;
	title: string;
	initialFocus: () => HTMLElement | null;
	finalFocus: () => HTMLElement | null;
	children: ReactNode;
}

function quickOpenEmptyMessage(isLoading: boolean, locale: AppLocale): string {
	return isLoading
		? translate(locale, "status.vault.reloading")
		: translate(locale, "noteList.empty.noMatching");
}

function QuickOpenCreateAction({
	title,
	onCreate,
	disabled,
	locale,
}: {
	title: string;
	onCreate: () => void | Promise<void>;
	disabled: boolean;
	locale: AppLocale;
}) {
	return (
		<div className="p-2">
			<Button
				type="button"
				variant="ghost"
				className="h-9 w-full justify-start gap-2 px-2 text-sm"
				disabled={disabled}
				onClick={() => {
					void onCreate();
				}}
			>
				<Plus size={14} className="shrink-0" />
				<span className="truncate">
					{translate(locale, "noteList.quickOpenCreate", { title })}
				</span>
			</Button>
		</div>
	);
}

function QuickOpenResultItem({
	result,
	selected,
	onSelect,
	onHover,
}: {
	result: NoteSearchResult;
	selected: boolean;
	onSelect: (entry: VaultEntry) => void;
	onHover: (event: ReactMouseEvent<HTMLDivElement>) => void;
}) {
	return (
		<ListboxItem
			value={result.entry.path}
			className={(state) =>
				cn(
					"flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors",
					state.selected || selected ? "bg-accent" : "hover:bg-secondary",
				)
			}
			onClick={() => onSelect(result.entry)}
			onMouseMove={onHover}
		>
			<span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm text-foreground">
				{result.TypeIcon && (
					<result.TypeIcon
						width={14}
						height={14}
						className="shrink-0"
						style={result.typeColor ? { color: result.typeColor } : undefined}
					/>
				)}
				<NoteTitleIcon icon={result.noteIcon} size={14} testId="note-search-item-icon" />
				<span className="truncate">{result.title}</span>
			</span>
			{(result.noteType || result.workspace) && (
				<span className="ml-2 flex shrink-0 items-center gap-1.5">
					{result.noteType && (
						<Badge
							variant="secondary"
							className="shrink-0 text-[11px]"
							style={
								result.typeColor
									? {
											color: result.typeColor,
											backgroundColor: result.typeLightColor,
										}
									: undefined
							}
						>
							{result.noteType}
						</Badge>
					)}
					<WorkspaceInitialsBadge
						workspace={result.workspace}
						testId="note-search-workspace-badge"
					/>
				</span>
			)}
		</ListboxItem>
	);
}

export function QuickOpenPalettePanel(props: QuickOpenPalettePanelProps) {
	const {
		inputRef,
		query,
		locale,
		results,
		selectedIndex,
		isLoading,
		onQueryChange,
		onSelect,
		onSelectedIndexChange,
		createAction,
	} = props;
	const lastMouseMoveRef = useRef<MouseMovementSnapshot | null>(null);
	const entriesByPath = new Map(results.map((result) => [result.entry.path, result.entry]));
	const placeholder = translate(locale, "noteList.searchPlaceholder");

	const handleHover = (index: number, event: ReactMouseEvent<HTMLDivElement>) => {
		const decision = detectIntentionalMouseMovement(event.nativeEvent, lastMouseMoveRef.current);
		lastMouseMoveRef.current = decision.snapshot;
		if (decision.moved) onSelectedIndexChange(index);
	};

	return (
		<div className="relative z-10 flex w-[500px] max-w-[90vw] max-h-[400px] flex-col self-start overflow-hidden rounded-xl border border-[var(--border-dialog)] bg-popover shadow-[0_8px_32px_var(--shadow-dialog)]">
			<Input
				ref={inputRef}
				className="h-auto rounded-none border-0 px-4 py-3 text-[15px] shadow-none focus-visible:ring-0"
				type="text"
				placeholder={placeholder}
				aria-label={placeholder}
				spellCheck={false}
				autoComplete="off"
				value={query}
				onChange={(event) => onQueryChange(event.target.value)}
			/>
			{results.length === 0 ? (
				<div className="flex-1 overflow-y-auto py-1">
					<div className="px-4 py-3 text-center text-[13px] text-muted-foreground">
						{quickOpenEmptyMessage(isLoading, locale)}
					</div>
				</div>
			) : (
				<Listbox
					aria-label="Quick open results"
					value={results[selectedIndex]?.entry.path ?? null}
					activation="manual"
					onValueChange={(path) => {
						const entry = entriesByPath.get(String(path));
						if (entry) onSelect(entry);
					}}
					className="flex-1 overflow-y-auto py-1"
				>
					{results.map((result, index) => (
						<QuickOpenResultItem
							key={result.entry.path}
							result={result}
							selected={index === selectedIndex}
							onSelect={onSelect}
							onHover={(event) => handleHover(index, event)}
						/>
					))}
				</Listbox>
			)}
			{createAction.canCreate && (
				<QuickOpenCreateAction
					title={createAction.title}
					onCreate={createAction.onCreate}
					disabled={createAction.disabled}
					locale={locale}
				/>
			)}
		</div>
	);
}

export function QuickOpenPaletteDialog({
	onClose,
	title,
	initialFocus,
	finalFocus,
	children,
}: QuickOpenPaletteDialogProps) {
	return (
		<Dialog
			open
			modal="trap-focus"
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
		>
			<DialogBackdrop className="fixed inset-0 z-[999] bg-[var(--shadow-dialog)]">
				<DialogClose
					aria-label="Close quick open"
					className="absolute inset-0 z-0 cursor-default border-0 bg-transparent p-0"
				/>
			</DialogBackdrop>
			<DialogContent
				data-testid="quick-open-palette"
				initialFocus={initialFocus}
				finalFocus={finalFocus}
				className="fixed left-1/2 top-[15vh] z-[1000] flex max-h-[400px] w-[500px] max-w-[90vw] -translate-x-1/2 flex-col self-start overflow-hidden rounded-xl border border-[var(--border-dialog)] bg-popover shadow-[0_8px_32px_var(--shadow-dialog)]"
			>
				<DialogTitle className="sr-only">{title}</DialogTitle>
				{children}
			</DialogContent>
		</Dialog>
	);
}
