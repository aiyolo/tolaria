import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteItemIcon,
  AutocompleteList,
} from '@ui-sdk/react/autocomplete'
import { isEmoji } from '../utils/emoji'
import { ICON_OPTIONS } from '../utils/iconRegistry'

const MAX_ICON_RESULTS = 24

type IconValue = string

interface IconEditableValueProps {
  value: IconValue
  onSave: (newValue: IconValue) => void
  onCancel: () => void
  isEditing: boolean
  onStartEdit: () => void
}

function isHttpUrl(value: IconValue): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function normalizeIconQuery(query: IconValue): string {
  return query.trim().toLowerCase()
}

function matchesIconQuery(name: string, query: IconValue): boolean {
  if (!query) return true

  const normalized = normalizeIconQuery(query)
  const spacedName = name.replace(/-/g, ' ')
  const dashedQuery = normalized.replace(/\s+/g, '-')
  return name.includes(dashedQuery) || spacedName.includes(normalized)
}

function filterIconOptions(query: IconValue) {
  return ICON_OPTIONS.filter((option) => matchesIconQuery(option.name, query)).slice(0, MAX_ICON_RESULTS)
}

function shouldSelectIconSuggestion(value: IconValue, suggestionCount: number): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  if (isEmoji(trimmed) || isHttpUrl(trimmed)) return false
  return suggestionCount > 0
}

function stepHighlightedIcon(current: number, direction: 'next' | 'previous', count: number): number {
  const offset = direction === 'next' ? 1 : -1
  return (current + offset + count) % count
}

function IconEditableInput({
  value,
  onSave,
  onCancel,
}: Pick<IconEditableValueProps, 'value' | 'onSave' | 'onCancel'>) {
  const [editValue, setEditValue] = useState(value)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const composingRef = useRef(false)
  const submittedRef = useRef(false)
  const filteredIcons = useMemo(() => filterIconOptions(editValue), [editValue])

  const save = (next: IconValue) => {
    if (submittedRef.current) return
    submittedRef.current = true
    onSave(next)
  }

  const handleSubmit = (text: string) => {
    if (composingRef.current || submittedRef.current) return
    save(text)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composingRef.current) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (filteredIcons.length === 0) return
      event.preventDefault()
      setHighlightedIndex((current) =>
        stepHighlightedIcon(current, event.key === 'ArrowDown' ? 'next' : 'previous', filteredIcons.length),
      )
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (shouldSelectIconSuggestion(editValue, filteredIcons.length)) {
        save(filteredIcons.at(highlightedIndex)?.name ?? editValue)
      } else {
        save(editValue)
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      if (submittedRef.current) return
      submittedRef.current = true
      onCancel()
    }
  }

  return (
    <div className="relative flex flex-col gap-2" data-testid="icon-editable-value">
      <Autocomplete
        value={editValue}
        onValueChange={(next) => {
          setEditValue(next)
          setHighlightedIndex(0)
        }}
        filter={(item, query) => matchesIconQuery(item.label, query)}
        openOnFocus
        autoHighlight
        onSubmit={handleSubmit}
      >
        <AutocompleteInput
          aria-label="Emoji, icon name, or URL"
          placeholder="Emoji, icon name, or URL"
          className="h-8 text-[12px]"
          data-testid="icon-editable-input"
          autoFocus
          onKeyDown={handleKeyDown}
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={() => {
            composingRef.current = false
          }}
        />
        <AutocompleteContent
          className="max-h-44 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-sm"
          style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4 }}
          data-testid="icon-picker-results"
        >
          {filteredIcons.length === 0 && (
            <div
              className="px-2 py-6 text-center text-[12px] text-muted-foreground"
              data-testid="icon-picker-empty"
            >
              No icons found
            </div>
          )}
          <AutocompleteList>
            {filteredIcons.map(({ name, Icon }) => (
              <AutocompleteItem
                key={name}
                value={name}
                label={name}
                className={(state) =>
                  `flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[12px] transition-colors ${
                    state.highlighted
                      ? 'bg-primary/10 text-primary'
                      : 'text-foreground hover:bg-accent hover:text-foreground'
                  }`
                }
                data-testid={`icon-picker-option-${name}`}
                onClick={() => {
                  if (composingRef.current) return
                  save(name)
                }}
                onMouseDown={(event) => event.preventDefault()}
              >
                <AutocompleteItemIcon>
                  <Icon size={14} aria-hidden="true" className="shrink-0" />
                </AutocompleteItemIcon>
                <span className="truncate">{name}</span>
              </AutocompleteItem>
            ))}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
    </div>
  )
}

export function IconEditableValue({
  value,
  onSave,
  onCancel,
  isEditing,
  onStartEdit,
}: IconEditableValueProps) {
  if (isEditing) {
    return <IconEditableInput key={value} value={value} onSave={onSave} onCancel={onCancel} />
  }

  return (
    <button
      type="button"
      className="inline-flex h-6 min-w-0 max-w-full cursor-pointer items-center truncate rounded-md border-0 bg-transparent px-2 text-left text-[12px] text-secondary-foreground transition-colors hover:bg-muted"
      onClick={onStartEdit}
      title={value || 'Click to edit'}
      data-testid="icon-editable-display"
    >
      {value || '\u2014'}
    </button>
  )
}
