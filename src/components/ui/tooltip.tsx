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

type TooltipProps = React.ComponentProps<typeof UiTooltip> & {
	delayDuration?: number;
};

function Tooltip({ delayDuration, ...props }: TooltipProps) {
	return <UiTooltip delay={delayDuration} {...props} />;
}

type TooltipTriggerProps = React.ComponentProps<typeof UiTooltipTrigger> & {
	asChild?: boolean;
};

const TooltipTrigger = React.forwardRef<HTMLElement, TooltipTriggerProps>(
	function TooltipTrigger({ asChild, children, ...props }, forwardedRef) {
		const render = asChild && React.isValidElement(children)
			? (children as React.ReactElement<Record<string, unknown>>)
			: undefined;
		return (
			<UiTooltipTrigger
				ref={forwardedRef as React.Ref<HTMLButtonElement>}
				render={render}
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
