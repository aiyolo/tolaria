import { useCallback, useMemo, useState } from 'react'
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import { cn } from '@/lib/utils'
import { ArrowUp, ArrowDown } from '@phosphor-icons/react'
import { translate, type AppLocale, type TranslationKey } from '../lib/i18n'
import { type SortOption, type SortDirection, getDefaultDirection, SORT_OPTIONS } from '../utils/noteListHelpers'

interface SortItem {
  value: SortOption
  label: string
}

const SORT_LABEL_KEYS = {
  modified: 'noteList.sort.modified',
  created: 'noteList.sort.created',
  title: 'noteList.sort.title',
  status: 'noteList.sort.status',
} satisfies Record<string, TranslationKey>
const SORT_LABEL_KEYS_BY_OPTION = new Map<string, TranslationKey>(Object.entries(SORT_LABEL_KEYS))
const SORT_MENU_OFFSET = 4
const SORT_MENU_VIEWPORT_PADDING = 8

function getLocalizedSortOptionLabel(option: SortOption, locale: AppLocale): string {
  if (option.startsWith('property:')) return option.slice('property:'.length)
  return translate(locale, SORT_LABEL_KEYS_BY_OPTION.get(option) ?? 'noteList.sort.modified')
}

function buildSortItems(locale: AppLocale, customProperties?: string[]): SortItem[] {
  const builtInItems = SORT_OPTIONS.map(({ value }) => ({
    value,
    label: getLocalizedSortOptionLabel(value, locale),
  }))
  const customItems = (customProperties ?? []).map((key) => ({
    value: `property:${key}` as SortOption,
    label: key,
  }))
  return [...builtInItems, ...customItems]
}

function getDirectionButtonClass(isActive: boolean, activeDirection: SortDirection, buttonDirection: SortDirection) {
  return cn(
    'flex items-center rounded p-0.5 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive && activeDirection === buttonDirection ? 'text-foreground' : 'text-muted-foreground opacity-40',
  )
}

interface SortDropdownProps {
  groupLabel: string
  current: SortOption
  direction: SortDirection
  customProperties?: string[]
  locale?: AppLocale
  /** Shows only the direction arrow; the sort property stays in the tooltip and menu. */
  iconOnly?: boolean
  onChange: (groupLabel: string, option: SortOption, direction: SortDirection) => void
}

export function SortDropdown(options: SortDropdownProps) {
  const { groupLabel, current, direction, customProperties, locale = 'en', iconOnly = false, onChange } = options
  const [open, setOpen] = useState(false)
  const sortItems = useMemo(() => buildSortItems(locale, customProperties), [customProperties, locale])
  const handleSelect = useCallback((option: SortOption, nextDirection: SortDirection) => {
    onChange(groupLabel, option, nextDirection)
    setOpen(false)
  }, [groupLabel, onChange])
  const currentLabel = getLocalizedSortOptionLabel(current, locale)
  const title = translate(locale, 'noteList.sort.by', { label: currentLabel })
  const DirectionIcon = direction === 'asc' ? ArrowUp : ArrowDown
  const builtInItems = sortItems.slice(0, SORT_OPTIONS.length)
  const customItems = sortItems.slice(SORT_OPTIONS.length)

  return (
    <Menu open={open} onOpenChange={setOpen} container={document.body}>
      <MenuTrigger
        className={cn(
          'flex items-center gap-0.5 rounded px-1 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
          'data-[open]:bg-accent data-[open]:text-foreground',
        )}
        onClick={(event) => { event.stopPropagation() }}
        title={title}
        aria-label={title}
        data-testid={`sort-button-${groupLabel}`}
      >
        <DirectionIcon size={iconOnly ? 16 : 12} data-testid={`sort-direction-icon-${groupLabel}`} />
        {!iconOnly && <span className="text-[10px] font-medium">{currentLabel}</span>}
      </MenuTrigger>
      <MenuContent
        align="end"
        sideOffset={SORT_MENU_OFFSET}
        collisionPadding={SORT_MENU_VIEWPORT_PADDING}
        aria-label={translate(locale, 'noteList.sort.menu', { label: groupLabel })}
        className="fixed z-[12000] w-[170px] max-h-[280px] overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md"
        data-testid={`sort-menu-${groupLabel}`}
        finalFocus="trigger"
      >
        <MenuRadioGroup
          name={groupLabel}
          value={current}
          onValueChange={(value) => {
            const option = value as SortOption
            handleSelect(option, option === current ? direction : getDefaultDirection(option))
          }}
        >
          <MenuGroup>
            {builtInItems.map((item) => <SortRow key={item.value} item={item} current={current} direction={direction} locale={locale} onSelect={handleSelect} />)}
          </MenuGroup>
          {customItems.length > 0 && <MenuSeparator data-testid="sort-separator" className="mx-2 my-1 border-t border-border" />}
          <MenuGroup>
            {customItems.map((item) => <SortRow key={item.value} item={item} current={current} direction={direction} locale={locale} onSelect={handleSelect} />)}
          </MenuGroup>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}

function SortRow({ item, current, direction, locale, onSelect }: {
  item: SortItem
  current: SortOption
  direction: SortDirection
  locale: AppLocale
  onSelect: (option: SortOption, nextDirection: SortDirection) => void
}) {
  const { value, label } = item
  const isActive = value === current
  return (
    <div className="flex items-center justify-between gap-1 rounded px-1 text-[12px] text-popover-foreground hover:bg-accent" style={{ minHeight: 28 }}>
      <MenuRadioItem value={value} className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-1 text-left text-inherit data-[checked]:font-medium data-[checked]:text-foreground" data-testid={`sort-option-${value}`}>
        <span className="truncate">{label}</span>
      </MenuRadioItem>
      <span className="flex items-center gap-0.5">
        <SortDirectionButton
          value={value}
          direction="asc"
          activeDirection={direction}
          isActive={isActive}
          onSelect={onSelect}
          icon={<ArrowUp size={12} />}
          locale={locale}
        />
        <SortDirectionButton
          value={value}
          direction="desc"
          activeDirection={direction}
          isActive={isActive}
          onSelect={onSelect}
          icon={<ArrowDown size={12} />}
          locale={locale}
        />
      </span>
    </div>
  )
}

function SortDirectionButton({ value, direction, activeDirection, isActive, onSelect, icon, locale }: {
  value: SortOption
  direction: SortDirection
  activeDirection: SortDirection
  isActive: boolean
  onSelect: (option: SortOption, nextDirection: SortDirection) => void
  icon: React.ReactNode
  locale: AppLocale
}) {
  return (
    <button
      type="button"
      className={getDirectionButtonClass(isActive, activeDirection, direction)}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(value, direction)
      }}
      data-testid={`sort-dir-${direction}-${value}`}
      title={translate(locale, direction === 'asc' ? 'noteList.sort.ascending' : 'noteList.sort.descending')}
    >
      {icon}
    </button>
  )
}
