import * as React from "react"
import {
  Popover as UiPopover,
  PopoverContent as UiPopoverContent,
  PopoverTrigger as UiPopoverTrigger,
} from "@ui-sdk/react/popover"

import { cn } from "@/lib/utils"
import { useMacosDismissableEscapeSurfaceRef } from "@/utils/macosDismissableEscapeSurface"

function Popover({ ...props }: React.ComponentProps<typeof UiPopover>) {
  return <UiPopover data-slot="popover" {...props} />
}

type PopoverTriggerProps = React.ComponentProps<typeof UiPopoverTrigger> & {
  asChild?: boolean
}

const PopoverTrigger = React.forwardRef<HTMLElement, PopoverTriggerProps>(
  function PopoverTrigger({ asChild, children, ...props }, forwardedRef) {
    const render = asChild && React.isValidElement(children)
      ? (children as React.ReactElement<Record<string, unknown>>)
      : undefined
    return (
      <UiPopoverTrigger
        ref={forwardedRef as React.Ref<HTMLButtonElement>}
        data-slot="popover-trigger"
        render={render}
        {...props}
      >
        {asChild ? undefined : children}
      </UiPopoverTrigger>
    )
  },
)

type PopoverContentProps = Omit<React.ComponentProps<typeof UiPopoverContent>, "children"> & {
  children?: React.ReactNode
}

const PopoverContent = React.forwardRef<HTMLDivElement, PopoverContentProps>(
  function PopoverContent(
    {
      className,
      align = "center",
      sideOffset = 4,
      collisionPadding = 8,
      children,
      ...props
    },
    forwardedRef,
  ) {
    const surfaceRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>(forwardedRef)

    return (
      <UiPopoverContent
        ref={surfaceRef}
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          "bg-popover text-popover-foreground z-[12000] w-72 origin-(--transform-origin) rounded-md border p-4 shadow-md outline-hidden",
          className,
        )}
        {...props}
      >
        {children}
      </UiPopoverContent>
    )
  },
)

const PopoverAnchor = React.forwardRef<HTMLDivElement, React.ComponentProps<"div">>(
  function PopoverAnchor(props, forwardedRef) {
    return <div ref={forwardedRef} data-slot="popover-anchor" {...props} />
  },
)

interface PopoverTextSlotProps extends React.HTMLAttributes<HTMLElement> {
  baseClassName: string
  element: "div" | "p"
  slot: string
}

function PopoverTextSlot({
  baseClassName,
  className,
  element,
  slot,
  ...props
}: PopoverTextSlotProps) {
  return React.createElement(
    element,
    {
      "data-slot": slot,
      className: cn(baseClassName, className),
      ...props,
    },
  )
}

function PopoverHeader(props: React.ComponentProps<"div">) {
  return (
    <PopoverTextSlot
      baseClassName="flex flex-col gap-1 text-sm"
      element="div"
      slot="popover-header"
      {...props}
    />
  )
}

function PopoverTitle(props: React.ComponentProps<"div">) {
  return <PopoverTextSlot baseClassName="font-medium" element="div" slot="popover-title" {...props} />
}

function PopoverDescription(props: React.ComponentProps<"p">) {
  return <PopoverTextSlot baseClassName="text-muted-foreground" element="p" slot="popover-description" {...props} />
}

export {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverAnchor,
  PopoverHeader,
  PopoverTitle,
  PopoverDescription,
}
