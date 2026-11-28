import { type ReactNode, useId } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import { Label } from "@ui-sdk/react/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectItemIndicator,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";

type SelectOption = { value: string; label: string };
type ControlWidth = "auto" | "compact" | "default" | "wide";

const SETTINGS_GROUP_ITEM_CLASS =
	"px-0 py-4";

function sanitizePositiveInteger(
	value: number | null | undefined,
	fallback: number,
): number {
	if (!isPositiveFiniteInteger(value)) return fallback;
	return Math.round(value);
}

function isPositiveFiniteInteger(
	value: number | null | undefined,
): value is number {
	if (value === null) return false;
	if (value === undefined) return false;
	if (!Number.isFinite(value)) return false;
	return value >= 1;
}

export function SettingsSection({
	children,
	id,
}: {
	children: ReactNode;
	id?: string;
	showDivider?: boolean;
}) {
	return (
		<div
			id={id}
			className="scroll-mt-4"
			style={{
				display: "flex",
				flexDirection: "column",
				gap: 16,
				padding: "24px 0",
			}}
		>
			{children}
		</div>
	);
}

export function SectionHeading({
	icon,
	title,
}: {
	icon?: ReactNode;
	title: string;
	description?: string;
}) {
	return (
		<div className="flex items-center gap-2">
			{icon ? (
				<span className="flex size-5 items-center justify-center text-muted-foreground">
					{icon}
				</span>
			) : null}
			<div
				style={{
					fontSize: 14,
					fontWeight: 600,
					color: "var(--foreground)",
				}}
			>
				{title}
			</div>
		</div>
	);
}

export function SettingsGroup({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-col">
			{children}
		</div>
	);
}

export function SettingsGroupItem({
	children,
	testId,
}: {
	children: ReactNode;
	testId?: string;
}) {
	return (
		<div className={SETTINGS_GROUP_ITEM_CLASS} data-testid={testId}>
			{children}
		</div>
	);
}

function controlWidthClass(width: ControlWidth): string {
	if (width === "auto") return "lg:w-auto";
	if (width === "compact") return "lg:w-56";
	if (width === "wide") return "lg:w-[420px]";
	return "lg:w-80";
}

export function SettingsRow({
	label,
	description,
	children,
	controlWidth = "default",
	testId,
}: {
	label: string;
	description?: string;
	children: ReactNode;
	controlWidth?: ControlWidth;
	testId?: string;
}) {
	return (
		<div
			className={`${SETTINGS_GROUP_ITEM_CLASS} flex flex-col gap-3 lg:flex-row lg:items-center`}
			data-testid={testId}
		>
			<div className="min-w-0 flex-1 space-y-1">
				<div className="break-words text-sm font-medium text-foreground">
					{label}
				</div>
				{description ? (
					<div className="break-words sr-only">
						{description}
					</div>
				) : null}
			</div>
			<div
				className={`w-full min-w-0 lg:shrink-0 ${controlWidthClass(controlWidth)}`}
			>
				{children}
			</div>
		</div>
	);
}

export function SelectControl({
	id,
	value,
	onValueChange,
	options,
	testId,
	ariaLabel,
	autoFocus = false,
}: {
	id?: string;
	value: string;
	onValueChange: (value: string) => void;
	options: SelectOption[];
	testId: string;
	ariaLabel: string;
	autoFocus?: boolean;
}) {
	return (
		<Select<string>
			items={options}
			value={value}
			onValueChange={(next) => onValueChange(next ?? "")}
		>
			<SelectTrigger
				id={id}
				className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] data-[placeholder]:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
				aria-label={ariaLabel}
				data-testid={testId}
				data-value={value}
				data-settings-autofocus={autoFocus ? "true" : undefined}
			>
				<SelectValue />
				<CaretDown className="size-4 opacity-50" aria-hidden="true" />
			</SelectTrigger>
			<SelectContent
				sideOffset={4}
				data-anchor-strategy="popper"
				data-settings-panel-portal="true"
				className="relative z-[12000] max-h-(--available-height) min-w-(--anchor-width) overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
			>
				{options.map((option) => (
					<SelectItem
						key={option.value}
						value={option.value}
						className="relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
					>
						{option.label}
						<SelectItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
							<Check className="size-4" aria-hidden="true" />
						</SelectItemIndicator>
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function NumberInputControl({
	value,
	onValueChange,
	testId,
	ariaLabel,
	disabled = false,
}: {
	value: number;
	onValueChange: (value: number) => void;
	testId: string;
	ariaLabel: string;
	disabled?: boolean;
}) {
	return (
		<Input
			id={testId}
			type="number"
			min={1}
			step={1}
			value={value}
			disabled={disabled}
			aria-label={ariaLabel}
			onChange={(event) =>
				onValueChange(
					sanitizePositiveInteger(Number(event.target.value), value),
				)
			}
			data-testid={testId}
			className="w-full bg-transparent"
		/>
	);
}

export function SettingsSwitchControl({
	id,
	label,
	checked,
	onChange,
	disabled = false,
}: {
	id?: string;
	label: string;
	checked: boolean;
	onChange: (value: boolean) => void;
	disabled?: boolean;
}) {
	return (
		<Switch
			id={id}
			checked={checked}
			onCheckedChange={onChange}
			aria-label={label}
			disabled={disabled}
		/>
	);
}

export function LabeledSelect({
	label,
	value,
	onValueChange,
	options,
	testId,
	autoFocus = false,
}: {
	label: string;
	value: string;
	onValueChange: (value: string) => void;
	options: Array<{ value: string; label: string }>;
	testId: string;
	autoFocus?: boolean;
}) {
	const triggerId = useId();

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
			<Label
				htmlFor={triggerId}
				style={{ fontSize: 12, fontWeight: 500, color: "var(--foreground)" }}
			>
				{label}
			</Label>
			<SelectControl
				id={triggerId}
				value={value}
				onValueChange={onValueChange}
				options={options}
				testId={testId}
				ariaLabel={label}
				autoFocus={autoFocus}
			/>
		</div>
	);
}

export function LabeledNumberInput({
	label,
	value,
	onValueChange,
	testId,
	disabled = false,
}: {
	label: string;
	value: number;
	onValueChange: (value: number) => void;
	testId: string;
	disabled?: boolean;
}) {
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
			<Label
				style={{ fontSize: 12, fontWeight: 500, color: "var(--foreground)" }}
				htmlFor={testId}
			>
				{label}
			</Label>
			<NumberInputControl
				value={value}
				onValueChange={onValueChange}
				testId={testId}
				ariaLabel={label}
				disabled={disabled}
			/>
		</div>
	);
}

export function SettingsSwitchRow({
	label,
	description,
	checked,
	onChange,
	disabled = false,
	testId,
}: {
	label: string;
	description: string;
	checked: boolean;
	onChange: (value: boolean) => void;
	disabled?: boolean;
	testId?: string;
}) {
	const generatedId = useId();
	const switchId = testId ?? generatedId;

	return (
		<Label
			htmlFor={switchId}
			className={`${SETTINGS_GROUP_ITEM_CLASS} flex flex-col gap-3 lg:flex-row lg:items-center`}
			style={{
				cursor: disabled ? "not-allowed" : "pointer",
				opacity: disabled ? 0.6 : 1,
			}}
			data-testid={testId}
		>
			<div className="min-w-0 flex-1 space-y-1">
				<div className="break-words text-sm font-medium text-foreground">
					{label}
				</div>
				<div className="break-words sr-only">
					{description}
				</div>
			</div>
			<div className="flex justify-start lg:shrink-0 lg:justify-end">
				<SettingsSwitchControl
					id={switchId}
					label={label}
					checked={checked}
					onChange={onChange}
					disabled={disabled}
				/>
			</div>
		</Label>
	);
}
