import { CaretUpDown } from '@phosphor-icons/react'
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
} from '@ui-sdk/react/combobox'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FilterFieldOptionsList } from './filter-builder/FilterFieldOptionsList'

const CONTENT_FIELDS = new Set(['body'])

type FilterFieldName = string

interface FilterFieldComboboxProps {
  value: FilterFieldName
  fields: FilterFieldName[]
  onChange: (value: FilterFieldName) => void
}

interface FieldGroup {
  key: 'property' | 'content'
  label: string
  options: FilterFieldName[]
}

function normalizeFieldQuery(query: string): string {
  return query.trim().toLowerCase()
}

function buildFieldGroups({ fields, currentValue, query }: {
  fields: FilterFieldName[]
  currentValue: FilterFieldName
  query: string
}): FieldGroup[] {
  const allFields = currentValue !== '' && !fields.includes(currentValue) ? [currentValue, ...fields] : fields
  const normalized = normalizeFieldQuery(query)
  const matches = (field: FilterFieldName) => normalized === '' || field.toLowerCase().includes(normalized)
  const propertyOptions = allFields.filter((field) => !CONTENT_FIELDS.has(field) && matches(field))
  const contentOptions = allFields.filter((field) => CONTENT_FIELDS.has(field) && matches(field))
  const groups: FieldGroup[] = []

  if (propertyOptions.length > 0) groups.push({ key: 'property', label: 'Properties', options: propertyOptions })
  if (contentOptions.length > 0) groups.push({ key: 'content', label: 'Content', options: contentOptions })

  return groups
}

export function FilterFieldCombobox({ value, fields, onChange }: FilterFieldComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState(value)
  const [hasTyped, setHasTyped] = useState(false)
  const [contentWidth, setContentWidth] = useState(220)
  const rootRef = useRef<HTMLDivElement>(null)

  const fieldGroups = useMemo(
    () => buildFieldGroups({ fields, currentValue: value, query: hasTyped ? query : '' }),
    [fields, value, query, hasTyped],
  )
  const hasResults = fieldGroups.some((group) => group.options.length > 0)

  useEffect(() => {
    if (!open) return

    const updateWidth = () => {
      const nextWidth = rootRef.current?.getBoundingClientRect().width ?? 220
      setContentWidth(Math.max(nextWidth, 220))
    }

    updateWidth()
    window.addEventListener('resize', updateWidth)
    return () => window.removeEventListener('resize', updateWidth)
  }, [open])

  return (
    <Combobox<string>
      value={value}
      onValueChange={(next) => {
        if (next && next !== value) onChange(next)
      }}
      query={query}
      onQueryChange={(next, details) => {
        setQuery(next)
        setHasTyped(details.reason === 'input-change')
        setOpen(true)
      }}
      open={open}
      onOpenChange={(next) => {
        if (!next) setHasTyped(false)
        setOpen(next)
      }}
      filter={false}
      itemToLabel={(item) => item}
    >
      <div ref={rootRef} className="relative flex-1 min-w-[160px]" data-testid="filter-field-combobox">
        <ComboboxInput
          aria-label="Filter field"
          className="h-8 pr-7 text-sm"
          data-testid="filter-field-combobox-input"
          onFocus={() => {
            setQuery(value)
            setHasTyped(false)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && open) {
              event.preventDefault()
              setOpen(false)
            }
          }}
        />
        <CaretUpDown
          size={14}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
      {open && (
      <ComboboxContent
        align="start"
        sideOffset={4}
        className="overflow-hidden p-1"
        style={{ width: contentWidth }}
        data-testid="filter-field-combobox-popover"
      >
        <div
          className="max-h-60 overflow-y-auto overscroll-contain"
          data-testid="filter-field-combobox-scroll-area"
          onWheelCapture={(event) => event.stopPropagation()}
        >
          <div data-testid="filter-field-combobox-options">
            {!hasResults && (
              <div className="px-2 py-6 text-center text-sm text-muted-foreground" data-testid="filter-field-combobox-empty">
                No results
              </div>
            )}
            {hasResults && (
              <FilterFieldOptionsList fieldGroups={fieldGroups} onSelect={(field) => onChange(field)} />
            )}
          </div>
        </div>
      </ComboboxContent>
      )}
    </Combobox>
  )
}
