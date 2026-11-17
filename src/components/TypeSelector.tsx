import { CaretUpDown, Check, StackSimple, WarningCircle } from '@phosphor-icons/react'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@ui-sdk/react/combobox'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { FrontmatterValue } from './Inspector'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { getTypeColor, getTypeLightColor } from '../utils/typeColors'
import { getTypeIcon } from './NoteItem'
import { CreateTypeDialog } from './CreateTypeDialog'
import { PROPERTY_CHIP_STYLE } from './propertyChipStyles'
import {
  PROPERTY_PANEL_LABEL_CLASS_NAME,
  PROPERTY_PANEL_LABEL_ICON_SLOT_CLASS_NAME,
  PROPERTY_PANEL_ROW_STYLE,
} from './propertyPanelLayout'
import { translate, type AppLocale } from '../lib/i18n'

const TYPE_NONE = '__none__'
const MIN_POPOVER_WIDTH = 220
const OPEN_COMBOBOX_KEYS = new Set(['ArrowDown', 'ArrowUp'])

interface TypeSelectorItemProps {
  type: string
  typeColorKeys: Record<string, string | null>
  typeIconKeys: Record<string, string | null>
}

function normalizeTypeQuery({ query }: { query: string }): string {
  return query.trim().toLowerCase()
}

function buildTypeOptions({
  availableTypes,
  currentType,
  query,
}: {
  availableTypes: string[]
  currentType: string | null | undefined
  query: string
}) {
  const normalized = normalizeTypeQuery({ query })
  const types = Array.from(new Set(currentType ? [...availableTypes, currentType] : availableTypes))
  const sortedTypes = types.sort((left, right) => left.localeCompare(right))
  const filteredTypes = sortedTypes.filter((type) => normalized === '' || type.toLowerCase().includes(normalized))

  if (normalized !== '') return filteredTypes
  return [TYPE_NONE, ...filteredTypes]
}

function shouldOpenCombobox(event: KeyboardEvent<HTMLButtonElement>) {
  return OPEN_COMBOBOX_KEYS.has(event.key)
}

function typeMetadataValue({
  type,
  metadata,
}: {
  type: string | null | undefined
  metadata: Record<string, string | null>
}): string | null {
  if (!type) return null
  const value = Reflect.get(metadata, type)
  return typeof value === 'string' ? value : null
}

function TypeSelectorItem({ type, typeColorKeys, typeIconKeys }: TypeSelectorItemProps) {
  const Icon = getTypeIcon(type, typeMetadataValue({ type, metadata: typeIconKeys }))
  const color = getTypeColor(type, typeMetadataValue({ type, metadata: typeColorKeys }))
  return (
    <>
      {/* eslint-disable-next-line react-hooks/static-components -- icon from static map lookup */}
      <Icon width={14} height={14} style={{ color }} />
      {type}
    </>
  )
}

function TypeSelectorValue({
  isA,
  typeColorKeys,
  typeIconKeys,
  locale,
}: {
  isA?: string | null
  typeColorKeys: Record<string, string | null>
  typeIconKeys: Record<string, string | null>
  locale: AppLocale
}) {
  if (!isA)
    return <span className="truncate text-muted-foreground">{translate(locale, 'inspector.properties.none')}</span>

  return (
    <span className="flex min-w-0 items-center gap-1">
      <TypeSelectorItem type={isA} typeColorKeys={typeColorKeys} typeIconKeys={typeIconKeys} />
    </span>
  )
}

function TypeRowLabel() {
  return (
    <span className={PROPERTY_PANEL_LABEL_CLASS_NAME}>
      <span className={PROPERTY_PANEL_LABEL_ICON_SLOT_CLASS_NAME} data-testid="type-row-icon-slot">
        <StackSimple size={14} className="shrink-0" data-testid="type-row-icon" />
      </span>
      <span className="min-w-0 truncate">Type</span>
    </span>
  )
}

function MissingTypeWarning({
  missingTypeName,
  locale,
  onCreateMissingType,
}: {
  missingTypeName: string
  locale: AppLocale
  onCreateMissingType?: (typeName: string) => boolean | undefined | Promise<boolean | undefined>
}) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const canCreateMissingType = Boolean(onCreateMissingType)

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn(
              'h-6 w-6 shrink-0 rounded-md border border-[var(--feedback-warning-border)] bg-[var(--feedback-warning-bg)] p-0 text-[var(--feedback-warning-text)] shadow-none hover:brightness-95',
              !canCreateMissingType && 'cursor-default',
            )}
            data-testid="missing-type-warning"
            aria-label={translate(locale, 'inspector.properties.missingTypeAria', { type: missingTypeName })}
            onClick={canCreateMissingType ? () => setDialogOpen(true) : undefined}
          >
            <WarningCircle size={14} weight="fill" aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{translate(locale, 'inspector.properties.missingType')}</TooltipContent>
      </Tooltip>
      {canCreateMissingType && (
        <CreateTypeDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          onCreate={(typeName) => onCreateMissingType?.(typeName)}
          initialName={missingTypeName}
        />
      )}
    </>
  )
}

function TypeRowValue({
  children,
  missingTypeName,
  locale,
  onCreateMissingType,
}: {
  children: ReactNode
  missingTypeName?: string | null
  locale: AppLocale
  onCreateMissingType?: (typeName: string) => boolean | undefined | Promise<boolean | undefined>
}) {
  return (
    <div className="flex min-w-0 items-center justify-start gap-1">
      <div className="min-w-0">{children}</div>
      {missingTypeName && (
        <MissingTypeWarning
          missingTypeName={missingTypeName}
          locale={locale}
          onCreateMissingType={onCreateMissingType}
        />
      )}
    </div>
  )
}

function ReadOnlyType({
  isA,
  customColorKey,
  onNavigate,
  missingTypeName,
  locale,
  onCreateMissingType,
}: {
  isA?: string | null
  customColorKey?: string | null
  onNavigate?: (target: string) => void
  missingTypeName?: string | null
  locale: AppLocale
  onCreateMissingType?: (typeName: string) => boolean | undefined | Promise<boolean | undefined>
}) {
  if (!isA) return null
  return (
    <div className="grid min-h-7 min-w-0 grid-cols-2 items-center gap-2 px-1.5" style={PROPERTY_PANEL_ROW_STYLE}>
      <TypeRowLabel />
      <TypeRowValue missingTypeName={missingTypeName} locale={locale} onCreateMissingType={onCreateMissingType}>
        {onNavigate ? (
          <button
            type="button"
            className="min-w-0 max-w-full truncate border-none cursor-pointer ring-inset hover:ring-1 hover:ring-current"
            style={{
              ...PROPERTY_CHIP_STYLE,
              background: getTypeLightColor(isA, customColorKey),
              color: getTypeColor(isA, customColorKey),
              display: 'inline-flex',
              alignItems: 'center',
            }}
            onClick={() => onNavigate(isA.toLowerCase())}
            title={isA}
          >
            {isA}
          </button>
        ) : (
          <span className="text-[12px] text-secondary-foreground">{isA}</span>
        )}
      </TypeRowValue>
    </div>
  )
}

interface TypeSelectorProps {
  isA?: string | null
  customColorKey?: string | null
  availableTypes: string[]
  typeColorKeys: Record<string, string | null>
  typeIconKeys: Record<string, string | null>
  onUpdateProperty?: (key: string, value: FrontmatterValue) => void
  onNavigate?: (target: string) => void
  missingTypeName?: string | null
  onCreateMissingType?: (typeName: string) => boolean | undefined | Promise<boolean | undefined>
  locale?: AppLocale
}

export function TypeSelector({ onUpdateProperty, ...props }: TypeSelectorProps) {
  if (!onUpdateProperty) {
    return (
      <ReadOnlyType
        isA={props.isA}
        customColorKey={props.customColorKey}
        onNavigate={props.onNavigate}
        missingTypeName={props.missingTypeName}
        locale={props.locale ?? 'en'}
        onCreateMissingType={props.onCreateMissingType}
      />
    )
  }

  return <EditableTypeSelector {...props} onUpdateProperty={onUpdateProperty} />
}

function EditableTypeSelector(
  functionOptions: Omit<TypeSelectorProps, 'onUpdateProperty'> & {
    onUpdateProperty: (key: string, value: FrontmatterValue) => void
  },
) {
  const {
    isA,
    customColorKey,
    availableTypes,
    typeColorKeys,
    typeIconKeys,
    missingTypeName,
    locale = 'en',
    onCreateMissingType,
    onUpdateProperty,
  } = functionOptions
  const currentValue = isA ?? TYPE_NONE
  const currentTypeColorKey = typeMetadataValue({ type: isA, metadata: typeColorKeys }) ?? customColorKey
  const typeColor = isA ? getTypeColor(isA, currentTypeColorKey) : undefined
  const typeLightColor = isA ? getTypeLightColor(isA, currentTypeColorKey) : undefined
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [contentWidth, setContentWidth] = useState(MIN_POPOVER_WIDTH)
  const rootRef = useRef<HTMLButtonElement>(null)
  const options = useMemo(
    () => buildTypeOptions({ availableTypes, currentType: isA, query }),
    [availableTypes, isA, query],
  )

  useEffect(() => {
    if (!open) return

    const updateWidth = () => {
      const nextWidth = rootRef.current?.getBoundingClientRect().width ?? MIN_POPOVER_WIDTH
      setContentWidth(Math.max(nextWidth, MIN_POPOVER_WIDTH))
    }

    updateWidth()
    window.addEventListener('resize', updateWidth)
    return () => {
      window.removeEventListener('resize', updateWidth)
    }
  }, [open])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) setQuery('')
  }

  const handleValueChange = (next: string | null) => {
    onUpdateProperty('type', next === TYPE_NONE || next === null ? null : next)
  }

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!shouldOpenCombobox(event)) return
    event.preventDefault()
    setOpen(true)
  }

  return (
    <div
      className="grid min-h-7 min-w-0 grid-cols-2 items-center gap-2 px-1.5"
      style={PROPERTY_PANEL_ROW_STYLE}
      data-testid="type-selector"
    >
      <TypeRowLabel />
      <TypeRowValue missingTypeName={missingTypeName} locale={locale} onCreateMissingType={onCreateMissingType}>
        <Combobox<string>
          value={currentValue}
          onValueChange={handleValueChange}
          open={open}
          onOpenChange={handleOpenChange}
          query={query}
          onQueryChange={setQuery}
          filter={false}
          autoHighlight
          itemToLabel={(value) => value}
        >
          <ComboboxTrigger
            ref={rootRef}
            aria-label={isA ?? translate(locale, 'inspector.properties.none')}
            className={cn(
              'inline-flex h-auto max-w-full items-center justify-center gap-1 whitespace-nowrap rounded-md border-none px-2 text-sm font-medium shadow-none ring-inset transition-all outline-none [&_svg]:pointer-events-none [&_svg]:shrink-0',
              'justify-between [&_svg]:text-current hover:ring-1 hover:ring-current',
              isA ? '' : 'bg-muted hover:bg-muted/80',
            )}
            style={{
              ...PROPERTY_CHIP_STYLE,
              background: typeLightColor ?? undefined,
              color: typeColor ?? undefined,
            }}
            onKeyDown={handleTriggerKeyDown}
          >
            <span className="flex min-w-0 items-center gap-1 truncate">
              <ComboboxValue>
                {(state) => (
                  <TypeSelectorValue
                    isA={state.value === TYPE_NONE ? null : typeof state.value === 'string' ? state.value : null}
                    typeColorKeys={typeColorKeys}
                    typeIconKeys={typeIconKeys}
                    locale={locale}
                  />
                )}
              </ComboboxValue>
            </span>
            <CaretUpDown size={14} aria-hidden="true" />
          </ComboboxTrigger>
          <ComboboxContent
            align="start"
            side="left"
            sideOffset={4}
            className="overflow-hidden p-1"
            style={{ width: contentWidth }}
          >
            <div className="border-b border-border p-1">
              <ComboboxInput
                autoFocus
                aria-label={translate(locale, 'inspector.properties.searchTypes')}
                placeholder={translate(locale, 'inspector.properties.searchTypes')}
                className="h-8 text-sm"
                data-testid="type-selector-search-input"
              />
            </div>
            <div className="max-h-60 overflow-y-auto p-1">
              <ComboboxEmpty className="px-2 py-6 text-center text-sm text-muted-foreground">
                {translate(locale, 'inspector.properties.noMatchingTypes')}
              </ComboboxEmpty>
              <ComboboxList>
                {options.map((type) => (
                  <ComboboxItem
                    key={type}
                    value={type}
                    className="h-auto w-full justify-between px-2 py-1.5 text-left font-normal data-highlighted:bg-muted"
                  >
                    {type === TYPE_NONE ? (
                      <span className="truncate text-muted-foreground">
                        {translate(locale, 'inspector.properties.none')}
                      </span>
                    ) : (
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <TypeSelectorItem type={type} typeColorKeys={typeColorKeys} typeIconKeys={typeIconKeys} />
                      </span>
                    )}
                    <ComboboxItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </ComboboxItemIndicator>
                  </ComboboxItem>
                ))}
              </ComboboxList>
            </div>
          </ComboboxContent>
        </Combobox>
      </TypeRowValue>
    </div>
  )
}
