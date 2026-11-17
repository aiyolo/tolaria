"use client";

import * as React from "react";
import {
	Tooltip as UiTooltip,
	TooltipArrow,
	TooltipContent as UiTooltipContent,
	TooltipTrigger as UiTooltipTrigger,
} from "@ui-sdk/react/tooltip";

import { cn } from "@/lib/utils";

type TooltipProviderProps = {
	children?: React.ReactNode;
	delayDuration?: number;
};

function TooltipProvider({ children }: TooltipProviderProps) {
	return <>{children}</>;
}

type TooltipControl = {
	open: boolean;
	setOpen: (open: boolean) => void;
};

const TooltipContext = React.createContext<TooltipControl | null>(null);

type TooltipProps = React.ComponentProps<typeof UiTooltip> & {
	delayDuration?: number;
	defaultOpen?: boolean;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
};

function Tooltip({
	delayDuration,
	defaultOpen = false,
	open: controlledOpen,
	onOpenChange,
	...props
}: TooltipProps) {
	const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
	const open = controlledOpen ?? uncontrolledOpen;
	const setOpen = (nextOpen: boolean) => {
		if (controlledOpen === undefined) setUncontrolledOpen(nextOpen);
		onOpenChange?.(nextOpen);
	};
	return (
		<TooltipContext.Provider value={{ open, setOpen }}>
			<UiTooltip open={open} onOpenChange={setOpen} delay={delayDuration} {...props} />
		</TooltipContext.Provider>
	);
}

type TooltipTriggerProps = React.ComponentProps<typeof UiTooltipTrigger> & {
	asChild?: boolean;
};

const TooltipTrigger = React.forwardRef<HTMLElement, TooltipTriggerProps>(
	function TooltipTrigger(
		{ asChild, children, onFocus, onBlur, onPointerEnter, onPointerLeave, ...props },
		forwardedRef,
	) {
		const control = React.useContext(TooltipContext);
		const render = asChild && React.isValidElement(children)
			? (children as React.ReactElement<Record<string, unknown>>)
			: undefined;
		return (
			<UiTooltipTrigger
				ref={forwardedRef as React.Ref<HTMLButtonElement>}
				render={render}
				onFocus={(event) => {
					onFocus?.(event);
					control?.setOpen(true);
				}}
				onBlur={(event) => {
					onBlur?.(event);
					control?.setOpen(false);
				}}
				onPointerEnter={(event) => {
					onPointerEnter?.(event);
					control?.setOpen(true);
				}}
				onPointerLeave={(event) => {
					onPointerLeave?.(event);
					control?.setOpen(false);
				}}
				{...props}
			>
				{asChild ? undefined : children}
			</UiTooltipTrigger>
		);
	},
);

type TooltipContentProps = Omit<
	React.ComponentProps<typeof UiTooltipContent>,
	"children"
> & {
	children?: React.ReactNode;
};

const TooltipContent = React.forwardRef<HTMLDivElement, TooltipContentProps>(
	function TooltipContent(
		{
			className,
			sideOffset = 0,
			collisionPadding = 8,
			children,
			style,
			...props
		},
		forwardedRef,
	) {
		return (
			<UiTooltipContent
				ref={forwardedRef}
				data-slot="tooltip-content"
				sideOffset={sideOffset}
				collisionPadding={collisionPadding}
				className="z-[1400] origin-(--transform-origin)"
				style={{ zoom: 1 }}
				{...props}
			>
				<div
					className={cn(
						"bg-foreground text-background w-fit max-w-[min(calc(var(--tooltip-content-available-width,22rem)/var(--tolaria-overlay-zoom-factor,1)),22rem)] rounded-md px-3 py-1.5 text-xs text-balance",
						className,
					)}
					style={{ zoom: "var(--tolaria-overlay-zoom-factor, 1)", ...style }}
				>
					{children}
				</div>
				<TooltipArrow
					className="bg-foreground fill-foreground z-50 rotate-45 rounded-[2px]"
					style={{
						width: "calc(0.625rem * var(--tolaria-overlay-zoom-factor, 1))",
						height: "calc(0.625rem * var(--tolaria-overlay-zoom-factor, 1))",
					}}
				/>
			</UiTooltipContent>
		);
	},
);

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
