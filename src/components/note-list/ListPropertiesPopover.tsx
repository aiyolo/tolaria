import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { Check, DotsSixVertical, SlidersHorizontal } from '@phosphor-icons/react'
import { Checkbox, CheckboxGroup, CheckboxIndicator } from '@ui-sdk/react/checkbox'
import { Listbox, ListboxItem } from '@ui-sdk/react/listbox'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../../lib/i18n'
import {
  OPEN_NOTE_LIST_PROPERTIES_EVENT,
  type NoteListPropertiesScope,
  type OpenListPropertiesEventDetail,
} from './noteListPropertiesEvents'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

type NoteListPropertyKey = string

export interface ListPropertiesPopoverProps {
  scope: NoteListPropertiesScope
  availableProperties: NoteListPropertyKey[]
  currentDisplay: NoteListPropertyKey[]
  onSave: (value: NoteListPropertyKey[] | null) => void
  triggerTitle: string
  triggerClassName?: string
  locale?: AppLocale
}

function getSelectedProperties(currentDisplay: NoteListPropertyKey[], availableProperties: NoteListPropertyKey[]) {
  return currentDisplay.filter((property) => availableProperties.includes(property))
}

function getOrderedItems(currentDisplay: NoteListPropertyKey[], availableProperties: NoteListPropertyKey[]) {
  const selected = getSelectedProperties(currentDisplay, availableProperties)
  const unselected = availableProperties.filter((property) => !selected.includes(property))
  return [...selected, ...unselected]
}

function normalizePropertyQuery(query: string) {
  return query.trim().toLowerCase()
}

function filterOrderedItems(orderedItems: NoteListPropertyKey[], query: string) {
  const normalized = normalizePropertyQuery(query)
  if (normalized === '') return orderedItems
  return orderedItems.filter((property) => property.toLowerCase().includes(normalized))
}

function reorderDisplayProperties(
  event: DragEndEvent,
  currentDisplay: NoteListPropertyKey[],
  availableProperties: NoteListPropertyKey[],
) {
  const { active, over } = event
  if (!over || active.id === over.id) return undefined

  const selected = getSelectedProperties(currentDisplay, availableProperties)
  const oldIndex = selected.indexOf(String(active.id) as NoteListPropertyKey)
  const newIndex = selected.indexOf(String(over.id) as NoteListPropertyKey)
  if (oldIndex === -1 || newIndex === -1) return undefined

  return arrayMove(selected, oldIndex, newIndex)
}

function stopOptionActivation(event: { stopPropagation: () => void }) {
  event.stopPropagation()
}

function stopOptionKeyboardActivation(event: KeyboardEvent<HTMLElement>) {
  if (event.key === ' ' || event.key === 'Enter') event.stopPropagation()
}

function SortablePropertyItem({
  id,
  locale = 'en',
}: {
  id: NoteListPropertyKey
  locale?: AppLocale
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id })
  const style = { transform: CSS.Transform.toString(transform), transition }

  return (
    <ListboxItem
      ref={setNodeRef}
      value={id}
      style={style}
      data-testid={`list-prop-item-${id}`}
      className="flex items-center gap-2 rounded px-1 py-1 text-[13px] hover:bg-muted data-highlighted:bg-muted"
    >
      <Checkbox
        value={id}
        aria-label={id}
        className="relative inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-transparent shadow-xs outline-none focus-visible:ring-[3px]"
        onClick={stopOptionActivation}
        onKeyDown={stopOptionKeyboardActivation}
      >
        <CheckboxIndicator className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Check className="size-3.5" />
        </CheckboxIndicator>
      </Checkbox>
      <span className="min-w-0 flex-1 truncate">{id}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing"
        aria-label={translate(locale, 'noteList.properties.reorder', { name: id })}
        {...attributes}
        {...listeners}
        tabIndex={-1}
        onClick={stopOptionActivation}
        onKeyDown={stopOptionKeyboardActivation}
      >
        <DotsSixVertical size={14} />
      </Button>
    </ListboxItem>
  )
}

function ListPropertiesOptionsList({
  filteredItems,
  sensors,
  locale = 'en',
  selected,
  label,
  onDragEnd,
  onSelectedChange,
}: {
  filteredItems: NoteListPropertyKey[]
  sensors: ReturnType<typeof useSensors>
  locale?: AppLocale
  selected: NoteListPropertyKey[]
  label: string
  onDragEnd: (event: DragEndEvent) => void
  onSelectedChange: (next: NoteListPropertyKey[]) => void
}) {
  return (
    <div className="max-h-60 overflow-y-auto" data-testid="list-properties-scroll-area">
      {filteredItems.length === 0 ? (
        <div className="px-1 py-2 text-[12px] text-muted-foreground">
          {translate(locale, 'noteList.properties.noMatches')}
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <CheckboxGroup
            aria-label={label}
            value={selected}
            onValueChange={onSelectedChange}
            className="pr-3"
          >
            <Listbox
              multiple
              value={selected}
              onValueChange={onSelectedChange}
              aria-label={label}
              className="pr-3"
            >
              <SortableContext items={filteredItems} strategy={verticalListSortingStrategy}>
                {filteredItems.map((key) => (
                  <SortablePropertyItem key={key} id={key} locale={locale} />
                ))}
              </SortableContext>
            </Listbox>
          </CheckboxGroup>
        </DndContext>
      )}
    </div>
  )
}

function useListPropertiesPopoverState({
  scope,
  availableProperties,
  currentDisplay,
  onSave,
}: Pick<ListPropertiesPopoverProps, 'scope' | 'availableProperties' | 'currentDisplay' | 'onSave'>) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const orderedItems = useMemo(
    () => getOrderedItems(currentDisplay, availableProperties),
    [availableProperties, currentDisplay],
  )
  const filteredItems = useMemo(() => filterOrderedItems(orderedItems, query), [orderedItems, query])
  const selected = useMemo(
    () => getSelectedProperties(currentDisplay, availableProperties),
    [availableProperties, currentDisplay],
  )
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenListPropertiesEventDetail>).detail
      if (detail?.scope === scope) setOpen(true)
    }
    window.addEventListener(OPEN_NOTE_LIST_PROPERTIES_EVENT, handler)
    return () => window.removeEventListener(OPEN_NOTE_LIST_PROPERTIES_EVENT, handler)
  }, [scope])

  const handleSelectedChange = useCallback((next: NoteListPropertyKey[]) => {
    const visible = new Set(filteredItems)
    const hiddenSelected = selected.filter((property) => !visible.has(property))
    const nextVisible = new Set(next.filter((property) => !hiddenSelected.includes(property)))
    const result = [
      ...currentDisplay.filter((property) => hiddenSelected.includes(property)),
      ...orderedItems.filter((property) => nextVisible.has(property)),
    ]
    onSave(result.length > 0 ? result : null)
  }, [currentDisplay, filteredItems, onSave, orderedItems, selected])

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const reordered = reorderDisplayProperties(event, currentDisplay, availableProperties)
      if (!reordered) return

      onSave(reordered)
    },
    [availableProperties, currentDisplay, onSave],
  )

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) setQuery('')
  }, [])

  return {
    open,
    query,
    filteredItems,
    selected,
    sensors,
    setQuery,
    handleDragEnd,
    handleOpenChange,
    handleSelectedChange,
  }
}

export function ListPropertiesPopover({ scope, availableProperties, currentDisplay, onSave, triggerTitle, triggerClassName, locale = 'en' }: ListPropertiesPopoverProps) {
  const state = useListPropertiesPopoverState({ scope, availableProperties, currentDisplay, onSave })
  const label = translate(locale, 'noteList.properties.showInNoteList')

  return (
    <Popover open={state.open} onOpenChange={state.handleOpenChange}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn('h-7 w-7 text-muted-foreground', triggerClassName)}
            title={triggerTitle}
            aria-label={triggerTitle}
            data-testid="list-properties-btn"
          >
            <SlidersHorizontal size={16} />
          </Button>
        }
      />
      <PopoverContent
        align="end"
        className="w-64 overflow-hidden p-2"
        data-testid="list-properties-popover"
      >
        <PopoverTitle className="mb-2 px-1 text-[11px] font-medium text-muted-foreground">
          {label}
        </PopoverTitle>
        <div className="mb-2">
          <Input
            value={state.query}
            onChange={(event) => state.setQuery(event.target.value)}
            placeholder={translate(locale, 'noteList.properties.searchPlaceholder')}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={state.open}
            aria-label={translate(locale, 'noteList.properties.searchLabel')}
            className="h-8 text-[13px]"
            data-testid="list-properties-combobox-input"
          />
        </div>
        <ListPropertiesOptionsList
          filteredItems={state.filteredItems}
          selected={state.selected}
          sensors={state.sensors}
          locale={locale}
          label={label}
          onDragEnd={state.handleDragEnd}
          onSelectedChange={state.handleSelectedChange}
        />
      </PopoverContent>
    </Popover>
  )
}
