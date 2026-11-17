import * as React from "react"
import { Check } from "@phosphor-icons/react"
import {
  Checkbox as CheckboxPrimitive,
  CheckboxIndicator,
  type CheckedState,
} from "@ui-sdk/react/checkbox"

import { cn } from "@/lib/utils"

export type { CheckedState } from "@ui-sdk/react/checkbox"

type CheckboxPrimitiveProps = React.ComponentProps<typeof CheckboxPrimitive>

interface CheckboxProps
  extends Omit<
    CheckboxPrimitiveProps,
    "checked" | "defaultChecked" | "onCheckedChange" | "className" | "children"
  > {
  checked?: CheckedState
  defaultChecked?: CheckedState
  onCheckedChange?: (checked: CheckedState) => void
  className?: string
  children?: React.ReactNode
}

function Checkbox({
  checked,
  defaultChecked,
  className,
  disabled = false,
  onCheckedChange,
  ...props
}: CheckboxProps) {
  const controlled = checked !== undefined
  const [uncontrolledChecked, setUncontrolledChecked] =
    React.useState<CheckedState>(defaultChecked ?? false)
  const value: CheckedState = controlled ? checked : uncontrolledChecked
  const isChecked = value === true

  return (
    <CheckboxPrimitive
      data-slot="checkbox"
      data-state={isChecked ? "checked" : "unchecked"}
      checked={value}
      disabled={disabled}
      onCheckedChange={(next) => {
        if (!controlled) setUncontrolledChecked(next)
        onCheckedChange?.(next)
      }}
      className={cn(
        "relative inline-flex size-4 shrink-0 items-center justify-center border-input dark:bg-input/30 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive appearance-none rounded-[4px] border shadow-xs transition-shadow outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      {isChecked && (
        <CheckboxIndicator
          aria-hidden="true"
          data-slot="checkbox-indicator"
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-primary-foreground transition-none"
        >
          <Check className="size-3.5" />
        </CheckboxIndicator>
      )}
    </CheckboxPrimitive>
  )
}

export { Checkbox }
