"use client"

import type * as React from "react"
import { Separator as SeparatorPrimitive } from "@ui-sdk/react/separator"

import { cn } from "@/lib/utils"

type SeparatorProps = Omit<
  React.ComponentProps<typeof SeparatorPrimitive>,
  "className" | "children"
> & {
  className?: string
  children?: React.ReactNode
}

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: SeparatorProps) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px",
        className
      )}
      {...props}
    />
  )
}

export { Separator }
