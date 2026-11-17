import { DotsThree } from '@phosphor-icons/react'
import { MenuTrigger } from '@ui-sdk/react/menu'
import { ActionTooltip } from '@/components/ui/action-tooltip'
import { Button } from '@/components/ui/button'

export interface BreadcrumbOverflowMenuTooltipControl {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onPointerEnter?: () => void
  onPointerLeave?: () => void
  onFocus?: () => void
  onBlur?: () => void
}

interface BreadcrumbOverflowMenuTriggerProps {
  label: string
  tooltipControl: BreadcrumbOverflowMenuTooltipControl
}

export function BreadcrumbOverflowMenuTrigger({
  label,
  tooltipControl,
}: BreadcrumbOverflowMenuTriggerProps) {
  return (
    <ActionTooltip
      copy={{ label }}
      side="bottom"
      align="end"
      open={tooltipControl.open}
      onOpenChange={tooltipControl.onOpenChange}
    >
      <MenuTrigger
        aria-label={label}
        data-testid="breadcrumb-overflow-menu-trigger"
        onPointerDown={(event) => {
          if (event.button === 0 && !event.ctrlKey) event.preventDefault()
        }}
        onPointerEnter={tooltipControl.onPointerEnter}
        onPointerLeave={tooltipControl.onPointerLeave}
        onFocus={tooltipControl.onFocus}
        onBlur={tooltipControl.onBlur}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="breadcrumb-bar__overflow-menu text-muted-foreground hover:text-foreground"
          >
            <DotsThree size={18} weight="bold" className="size-[16px]" />
          </Button>
        }
      />
    </ActionTooltip>
  )
}
