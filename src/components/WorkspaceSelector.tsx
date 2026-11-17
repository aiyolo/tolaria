import { CaretUpDown, Check, Cube } from '@phosphor-icons/react'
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
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { WorkspaceIdentity } from '../types'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../lib/i18n'
import { PROPERTY_CHIP_STYLE } from './propertyChipStyles'
import {
  PROPERTY_PANEL_LABEL_CLASS_NAME,
  PROPERTY_PANEL_LABEL_ICON_SLOT_CLASS_NAME,
  PROPERTY_PANEL_ROW_STYLE,
} from './propertyPanelLayout'

const MIN_POPOVER_WIDTH = 220
const OPEN_COMBOBOX_KEYS = new Set(['ArrowDown', 'ArrowUp'])

interface WorkspaceSelectorProps {
  currentWorkspace?: WorkspaceIdentity | null
  locale?: AppLocale
  onChangeWorkspace?: (workspace: WorkspaceIdentity) => void | Promise<void>
  workspaces: WorkspaceIdentity[]
}

function normalizeWorkspaceQuery(query: string): string {
  return query.trim().toLowerCase()
}

function workspaceColor(workspace?: WorkspaceIdentity | null): string | undefined {
  return workspace?.color ? `var(--accent-${workspace.color})` : undefined
}

function workspaceLightColor(workspace?: WorkspaceIdentity | null): string | undefined {
  return workspace?.color ? `var(--accent-${workspace.color}-light)` : undefined
}

function uniqueWorkspaceOptions(
  workspaces: WorkspaceIdentity[],
  currentWorkspace?: WorkspaceIdentity | null,
): WorkspaceIdentity[] {
  const byPath = new Map<string, WorkspaceIdentity>()
  for (const workspace of workspaces) {
    if (workspace.available === false || workspace.mounted === false) continue
    byPath.set(workspace.path, workspace)
  }
  if (currentWorkspace) byPath.set(currentWorkspace.path, currentWorkspace)
  return [...byPath.values()].sort((left, right) => left.label.localeCompare(right.label))
}

function buildWorkspaceOptions({
  allOptions,
  query,
}: {
  allOptions: WorkspaceIdentity[]
  query: string
}): WorkspaceIdentity[] {
  const normalizedQuery = normalizeWorkspaceQuery(query)
  return allOptions.filter((workspace) => {
    if (normalizedQuery === '') return true
    return workspace.label.toLowerCase().includes(normalizedQuery)
      || workspace.alias.toLowerCase().includes(normalizedQuery)
  })
}

function shouldOpenCombobox(event: KeyboardEvent<HTMLButtonElement>) {
  return OPEN_COMBOBOX_KEYS.has(event.key)
}

function reportWorkspaceChangeFailure(error: unknown) {
  console.error('Failed to change workspace:', error)
}

function WorkspaceRowLabel({ locale }: { locale: AppLocale }) {
  return (
    <span className={PROPERTY_PANEL_LABEL_CLASS_NAME}>
      <span
        className={PROPERTY_PANEL_LABEL_ICON_SLOT_CLASS_NAME}
        data-testid="workspace-row-icon-slot"
      >
        <Cube size={14} className="shrink-0" data-testid="workspace-row-icon" />
      </span>
      <span className="min-w-0 truncate">{translate(locale, 'inspector.properties.workspace')}</span>
    </span>
  )
}

function WorkspaceSelectorValue({
  currentWorkspace,
  locale,
}: {
  currentWorkspace?: WorkspaceIdentity | null
  locale: AppLocale
}) {
  if (!currentWorkspace) {
    return <span className="truncate text-muted-foreground">{translate(locale, 'inspector.properties.none')}</span>
  }
  return <span className="min-w-0 truncate">{currentWorkspace.label}</span>
}

function ReadOnlyWorkspaceSelector({
  currentWorkspace,
  locale,
}: {
  currentWorkspace?: WorkspaceIdentity | null
  locale: AppLocale
}) {
  if (!currentWorkspace) return null
  return (
    <div className="grid min-h-7 min-w-0 grid-cols-2 items-center gap-2 px-1.5" style={PROPERTY_PANEL_ROW_STYLE}>
      <WorkspaceRowLabel locale={locale} />
      <span
        className="min-w-0 max-w-full truncate text-[12px] font-medium"
        style={{
          ...PROPERTY_CHIP_STYLE,
          background: workspaceLightColor(currentWorkspace) ?? 'var(--muted)',
          color: workspaceColor(currentWorkspace) ?? 'var(--secondary-foreground)',
          display: 'inline-flex',
          alignItems: 'center',
        }}
        title={currentWorkspace.label}
      >
        {currentWorkspace.label}
      </span>
    </div>
  )
}

export function WorkspaceSelector({
  currentWorkspace,
  locale = 'en',
  onChangeWorkspace,
  workspaces,
}: WorkspaceSelectorProps) {
  const optionsForVisibility = useMemo(
    () => uniqueWorkspaceOptions(workspaces, currentWorkspace),
    [currentWorkspace, workspaces],
  )

  if (!currentWorkspace || optionsForVisibility.length <= 1) return null
  if (!onChangeWorkspace) {
    return <ReadOnlyWorkspaceSelector currentWorkspace={currentWorkspace} locale={locale} />
  }

  return (
    <EditableWorkspaceSelector
      currentWorkspace={currentWorkspace}
      locale={locale}
      onChangeWorkspace={onChangeWorkspace}
      workspaces={optionsForVisibility}
    />
  )
}

function EditableWorkspaceSelector({
  currentWorkspace,
  locale,
  onChangeWorkspace,
  workspaces,
}: {
  currentWorkspace: WorkspaceIdentity
  locale: AppLocale
  onChangeWorkspace: (workspace: WorkspaceIdentity) => void | Promise<void>
  workspaces: WorkspaceIdentity[]
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [contentWidth, setContentWidth] = useState(MIN_POPOVER_WIDTH)
  const rootRef = useRef<HTMLButtonElement>(null)
  const allOptions = useMemo(
    () => uniqueWorkspaceOptions(workspaces, currentWorkspace),
    [currentWorkspace, workspaces],
  )
  const options = useMemo(() => buildWorkspaceOptions({ allOptions, query }), [allOptions, query])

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

  const handleValueChange = (nextPath: string | null) => {
    if (!nextPath || nextPath === currentWorkspace.path) return
    const nextWorkspace = allOptions.find((workspace) => workspace.path === nextPath)
    if (!nextWorkspace) return
    void Promise.resolve(onChangeWorkspace(nextWorkspace)).catch(reportWorkspaceChangeFailure)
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
      data-testid="workspace-selector"
    >
      <WorkspaceRowLabel locale={locale} />
      <div className="flex min-w-0 items-center justify-start">
        <Combobox<string>
          value={currentWorkspace.path}
          onValueChange={handleValueChange}
          open={open}
          onOpenChange={handleOpenChange}
          query={query}
          onQueryChange={setQuery}
          filter={false}
          autoHighlight
          itemToLabel={(value) => allOptions.find((workspace) => workspace.path === value)?.label ?? value}
        >
          <ComboboxTrigger
            ref={rootRef}
            aria-label={currentWorkspace.label}
            className={cn(
              'inline-flex h-auto max-w-full items-center justify-center gap-1 whitespace-nowrap rounded-md border-none px-2 text-sm font-medium shadow-none ring-inset transition-all outline-none [&_svg]:pointer-events-none [&_svg]:shrink-0',
              'justify-between [&_svg]:text-current hover:ring-1 hover:ring-current',
            )}
            style={{
              ...PROPERTY_CHIP_STYLE,
              background: workspaceLightColor(currentWorkspace) ?? undefined,
              color: workspaceColor(currentWorkspace) ?? undefined,
            }}
            onKeyDown={handleTriggerKeyDown}
          >
            <span className="flex min-w-0 items-center truncate">
              <ComboboxValue>
                {(state) => (
                  <WorkspaceSelectorValue
                    currentWorkspace={
                      allOptions.find((workspace) => workspace.path === state.value) ?? currentWorkspace
                    }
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
                aria-label={translate(locale, 'inspector.properties.searchWorkspaces')}
                placeholder={translate(locale, 'inspector.properties.searchWorkspaces')}
                className="h-8 text-sm"
                data-testid="workspace-selector-search-input"
              />
            </div>
            <div className="max-h-60 overflow-y-auto p-1">
              <ComboboxEmpty className="px-2 py-6 text-center text-sm text-muted-foreground">
                {translate(locale, 'inspector.properties.noMatchingWorkspaces')}
              </ComboboxEmpty>
              <ComboboxList>
                {options.map((workspace) => (
                  <ComboboxItem
                    key={workspace.path}
                    value={workspace.path}
                    keywords={[workspace.alias]}
                    className="h-auto w-full justify-between px-2 py-1.5 text-left font-normal data-highlighted:bg-muted"
                  >
                    <span className="min-w-0 truncate">{workspace.label}</span>
                    <ComboboxItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </ComboboxItemIndicator>
                  </ComboboxItem>
                ))}
              </ComboboxList>
            </div>
          </ComboboxContent>
        </Combobox>
      </div>
    </div>
  )
}
