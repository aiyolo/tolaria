import { CaretDown, Check } from '@phosphor-icons/react'
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from '@ui-sdk/react/select'
import { useId } from 'react'
import { cn } from '@/lib/utils'
import type { GitRepositoryOption } from '../utils/gitRepositories'

const SELECT_TRIGGER_CLASS = "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
const SELECT_CONTENT_CLASS = "z-[12000] max-h-(--available-height) min-w-[8rem] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
const SELECT_ITEM_CLASS = "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

interface GitRepositorySelectProps {
  label: string
  onChange: (path: string) => void
  repositories: GitRepositoryOption[]
  selectedPath: string
  testId?: string
}

export function GitRepositorySelect({
  label,
  onChange,
  repositories,
  selectedPath,
  testId,
}: GitRepositorySelectProps) {
  const triggerId = useId()

  if (repositories.length <= 1) return null

  const items = repositories.map((repository) => ({ value: repository.path, label: repository.label }))

  return (
    <label htmlFor={triggerId} className="flex min-w-0 items-center gap-2 text-[11px] font-medium text-muted-foreground">
      <span className="shrink-0">{label}</span>
      <Select<string> items={items} value={selectedPath} onValueChange={(next) => { if (next !== null) onChange(next) }}>
        <SelectTrigger
          id={triggerId}
          aria-label={label}
          className={cn(SELECT_TRIGGER_CLASS, "h-7 min-w-0 max-w-44 flex-1 border-border bg-[var(--bg-input)] px-2 text-xs")}
          data-testid={testId}
        >
          <SelectValue />
          <CaretDown className="size-4 opacity-50" aria-hidden="true" />
        </SelectTrigger>
        <SelectContent align="end" className={cn(SELECT_CONTENT_CLASS, "z-[13000]")}>
          {repositories.map((repository) => (
            <SelectItem key={repository.path} value={repository.path} label={repository.label} className={cn(SELECT_ITEM_CLASS, "text-xs")}>
              {repository.label}
              <SelectItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
                <Check size={14} aria-hidden="true" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}
