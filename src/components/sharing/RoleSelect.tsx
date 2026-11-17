import { CaretDown, Check } from '@phosphor-icons/react'
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from '@ui-sdk/react/select'
import { useId } from 'react'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../../lib/i18n'
import type { SharedRole } from '../../lib/sharing/vaultAccess'
import { roleKey, SHARED_ROLES } from './shareView'

const SELECT_TRIGGER_CLASS = "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
const SELECT_CONTENT_CLASS = "z-[12000] max-h-(--available-height) min-w-[8rem] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
const SELECT_ITEM_CLASS = "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

interface RoleSelectProps {
  value: SharedRole
  onChange: (role: SharedRole) => void
  label: string
  disabled?: boolean
  testId?: string
  locale: AppLocale
}

/** Editor or viewer, for an invitation or an existing share. */
export function RoleSelect({ value, onChange, label, disabled, testId, locale }: RoleSelectProps) {
  const id = useId()
  const items = SHARED_ROLES.map((role) => ({ value: role, label: translate(locale, roleKey(role)) }))
  return (
    <Select<string> items={items} value={value} onValueChange={(next) => onChange(next as SharedRole)} disabled={disabled}>
      <SelectTrigger
        id={id}
        aria-label={label}
        className={cn(SELECT_TRIGGER_CLASS, "h-9 w-[7.5rem] shrink-0")}
        data-testid={testId}
      >
        <SelectValue />
        <CaretDown className="size-4 opacity-50" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent className={SELECT_CONTENT_CLASS}>
        {SHARED_ROLES.map((role) => (
          <SelectItem key={role} value={role} label={translate(locale, roleKey(role))} className={SELECT_ITEM_CLASS}>
            {translate(locale, roleKey(role))}
            <SelectItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
              <Check size={14} aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
