import * as React from "react"
import {
  Switch as SwitchPrimitive,
  SwitchThumb,
  type SwitchState,
} from "@ui-sdk/react/switch"

import { cn } from "@/lib/utils"

type SwitchPrimitiveProps = React.ComponentProps<typeof SwitchPrimitive>

interface SwitchProps
  extends Omit<
    SwitchPrimitiveProps,
    "checked" | "defaultChecked" | "onCheckedChange" | "className" | "children"
  > {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  className?: string
  children?: React.ReactNode
}

function Switch({
  checked,
  defaultChecked,
  className,
  onCheckedChange,
  type = "button",
  ...props
}: SwitchProps) {
  const controlled = checked !== undefined
  const [uncontrolledChecked, setUncontrolledChecked] = React.useState(
    defaultChecked ?? false
  )
  const value = controlled ? checked : uncontrolledChecked

  return (
    <SwitchPrimitive
      data-slot="switch"
      data-state={value ? "checked" : "unchecked"}
      type={type}
      checked={value}
      onCheckedChange={(next) => {
        if (!controlled) setUncontrolledChecked(next)
        onCheckedChange?.(next)
      }}
      className={(state: SwitchState) =>
        cn(
          "peer inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent shadow-xs transition-colors outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
          state.checked ? "bg-primary" : "bg-input",
          className
        )
      }
      {...props}
    >
      <SwitchThumb
        className={(state: SwitchState) =>
          cn(
            "pointer-events-none block size-4 rounded-full bg-background transition-transform",
            state.checked ? "translate-x-4" : "translate-x-0"
          )
        }
      />
    </SwitchPrimitive>
  )
}

export { Switch }
