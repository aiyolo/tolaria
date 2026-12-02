import { createElement, forwardRef, useRef, useEffect, useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { CaretDown, Check, X } from '@phosphor-icons/react'
import { Input } from '@ui-sdk/react/input'
import { Listbox, ListboxItem } from '@ui-sdk/react/listbox'
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from '@ui-sdk/react/select'
import { cn } from '@/lib/utils'
import type { SearchResult, VaultEntry } from '../types'
import { useUnifiedSearch } from '../hooks/useUnifiedSearch'
import { getTypeColor, buildTypeEntryMap } from '../utils/typeColors'
import { formatSearchSubtitle } from '../utils/noteListHelpers'
import type { DateDisplayFormat } from '../utils/dateDisplay'
import { scrollSelectedHTMLChildIntoView } from '../utils/domScroll'
import { getTypeIcon } from './NoteItem'
import { NoteTitleIcon } from './NoteTitleIcon'
import { WorkspaceInitialsBadge } from './WorkspaceInitialsBadge'
import { useDateDisplayFormat } from '../hooks/useAppPreferences'
import { APP_COMMAND_IDS, getAppCommandShortcutDisplay } from '../hooks/appCommandCatalog'
import { translate, type AppLocale } from '../lib/i18n'

interface SearchPanelProps {
  open: boolean
  vaultPath: string
  entries: VaultEntry[]
  onSelectNote: (entry: VaultEntry) => void
  onClose: () => void
  initialQuery?: string
  onQueryChange?: (query: string) => void
  layout?: 'dialog' | 'sidebar'
  mode?: 'all' | 'file' | 'text'
  locale?: AppLocale
}

type SearchScope = 'all' | 'title' | 'content'

interface SearchQueryParts {
  include: string[]
  exclude: string[]
}

function parseSearchQuery(query: string): SearchQueryParts {
  const tokens: string[] = []
  let current = ''
  let quoted = false
  for (const char of query) {
    if (char === '"') {
      quoted = !quoted
      continue
    }
    if (/\s/.test(char) && !quoted) {
      if (current) tokens.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current) tokens.push(current)

  const include: string[] = []
  const exclude: string[] = []
  for (const token of tokens) {
    const term = token.startsWith('-') ? token.slice(1) : token
    if (!term) continue
    ;(token.startsWith('-') ? exclude : include).push(term.toLocaleLowerCase())
  }
  return { include, exclude }
}

function matchesSearchScope(
  result: SearchResult,
  entry: VaultEntry | undefined,
  queryParts: SearchQueryParts,
  scope: SearchScope,
): boolean {
  if (scope === 'all' || queryParts.include.length === 0) return true
  const title = (entry?.title ?? result.title).toLocaleLowerCase()
  const titleHasAllTerms = queryParts.include.every((term) => title.includes(term))
  return scope === 'title' ? titleHasAllTerms : !titleHasAllTerms
}

function highlightTerms(text: string, terms: string[]): React.ReactNode {
  const activeTerms = [...new Set(terms.filter(Boolean))].sort((a, b) => b.length - a.length)
  if (!text || activeTerms.length === 0) return text
  const pattern = new RegExp(`(${activeTerms.map(escapeRegExp).join('|')})`, 'gi')
  return text.split(pattern).map((part, index) =>
    activeTerms.some((term) => term.toLocaleLowerCase() === part.toLocaleLowerCase()) ? (
      <mark key={`${part}-${index}`} className="rounded bg-[var(--state-selected)] px-0.5 text-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

type SearchKeyboardAction = 'close' | 'next' | 'previous' | 'select'
// WKWebView can emit duplicate non-text navigation keydowns around native key injection.
const NATIVE_KEYDOWN_DUPLICATE_WINDOW_MS = 500
const handledSearchKeyboardEvents = new WeakSet<Event>()

interface SearchKeyboardEvent {
  target?: EventTarget | null
  key: string
  nativeEvent?: Event
  preventDefault: () => void
  repeat?: boolean
  stopImmediatePropagation?: () => void
  stopPropagation?: () => void
  timeStamp?: number
}

interface SearchKeydownRecord {
  key: string
  timeStamp: number
}

interface SearchKeyboardActionContext {
  handleSelect: (result: SearchResult) => void
  onClose: () => void
  resultsRef: React.MutableRefObject<SearchResult[]>
  selectedIndexRef: React.MutableRefObject<number>
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>
}

function resolveSearchKeyboardAction(key: string): SearchKeyboardAction | null {
  switch (key) {
    case 'Escape':
      return 'close'
    case 'ArrowDown':
      return 'next'
    case 'ArrowUp':
      return 'previous'
    case 'Enter':
      return 'select'
    default:
      return null
  }
}

function nextSearchSelectionIndex(
  action: Extract<SearchKeyboardAction, 'next' | 'previous'>,
  currentIndex: number,
  resultCount: number,
): number {
  if (resultCount <= 0) return 0
  if (action === 'next') return Math.min(currentIndex + 1, resultCount - 1)
  return Math.max(currentIndex - 1, 0)
}

function shouldHandleKeydown(
  event: SearchKeyboardEvent,
  pressedKeys: Set<string>,
  handledEvents: WeakSet<Event>,
  recentKeydownRef: React.MutableRefObject<SearchKeydownRecord | null>,
): boolean {
  const eventIdentity = resolveSearchKeyboardEventIdentity(event)
  if (eventIdentity) {
    if (handledEvents.has(eventIdentity)) return false
    handledEvents.add(eventIdentity)
  }

  if (isDuplicateNativeKeydown(event, recentKeydownRef.current)) {
    return false
  }

  rememberSearchKeydown(event, recentKeydownRef)
  if (event.repeat) return true
  if (pressedKeys.has(event.key)) return false

  pressedKeys.add(event.key)
  return true
}

function isDuplicateNativeKeydown(event: SearchKeyboardEvent, previous: SearchKeydownRecord | null): boolean {
  const timeStamp = resolveSearchKeyboardEventTimestamp(event)
  if (!previous || timeStamp === null || previous.key !== event.key) return false

  const elapsedMs = timeStamp - previous.timeStamp
  return elapsedMs >= 0 && elapsedMs <= NATIVE_KEYDOWN_DUPLICATE_WINDOW_MS
}

function rememberSearchKeydown(
  event: SearchKeyboardEvent,
  recentKeydownRef: React.MutableRefObject<SearchKeydownRecord | null>,
) {
  const timeStamp = resolveSearchKeyboardEventTimestamp(event)
  if (timeStamp !== null) recentKeydownRef.current = { key: event.key, timeStamp }
}

function resolveSearchKeyboardEventTimestamp(event: SearchKeyboardEvent): number | null {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now()

  const { timeStamp } = event
  return typeof timeStamp === 'number' && Number.isFinite(timeStamp) ? timeStamp : null
}

function resolveSearchKeyboardEventIdentity(event: SearchKeyboardEvent): Event | null {
  if (event.nativeEvent instanceof Event) return event.nativeEvent
  if (event instanceof Event) return event
  return null
}

function applySearchSelection(
  action: Extract<SearchKeyboardAction, 'next' | 'previous'>,
  resultsRef: React.MutableRefObject<SearchResult[]>,
  selectedIndexRef: React.MutableRefObject<number>,
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>,
) {
  const nextIndex = nextSearchSelectionIndex(action, selectedIndexRef.current, resultsRef.current.length)
  selectedIndexRef.current = nextIndex
  setSelectedIndex(nextIndex)
}

function performSearchKeyboardAction(action: SearchKeyboardAction, context: SearchKeyboardActionContext) {
  if (action === 'close') {
    context.onClose()
    return
  }

  if (action === 'select') {
    const result = context.resultsRef.current[context.selectedIndexRef.current]
    if (result) context.handleSelect(result)
    return
  }

  applySearchSelection(action, context.resultsRef, context.selectedIndexRef, context.setSelectedIndex)
}

function useSearchKeyboardDocumentListeners({
  handleKeyDown,
  handleKeyUp,
  open,
  pressedKeysRef,
}: {
  handleKeyDown: (event: KeyboardEvent) => void
  handleKeyUp: (event: KeyboardEvent) => void
  open: boolean
  pressedKeysRef: React.MutableRefObject<Set<string>>
}) {
  useEffect(() => {
    const pressedKeys = pressedKeysRef.current
    if (!open) {
      pressedKeys.clear()
      return
    }

    document.addEventListener('keydown', handleKeyDown, true)
    document.addEventListener('keyup', handleKeyUp, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      document.removeEventListener('keyup', handleKeyUp, true)
      pressedKeys.clear()
    }
  }, [handleKeyDown, handleKeyUp, open, pressedKeysRef])
}

function searchVaultPathsForEntries(entries: VaultEntry[], fallbackVaultPath: string): string | string[] {
  const paths = entries.map((entry) => entry.workspace?.path).filter((path): path is string => !!path)
  return paths.length > 0 ? [...new Set(paths)] : fallbackVaultPath
}

function shouldShowWorkspace(entries: VaultEntry[]): boolean {
  return new Set(entries.map((entry) => entry.workspace?.alias).filter(Boolean)).size > 1
}

function useSearchSelectionRefs(results: SearchResult[], selectedIndex: number) {
  const resultsRef = useRef(results)
  const selectedIndexRef = useRef(selectedIndex)

  useLayoutEffect(() => {
    resultsRef.current = results
    selectedIndexRef.current = selectedIndex
  }, [results, selectedIndex])

  return { resultsRef, selectedIndexRef }
}

function useSearchEntryData(entries: VaultEntry[]) {
  const typeEntryMap = useMemo(() => buildTypeEntryMap(entries), [entries])
  const entryLookup = useMemo(() => {
    const map = new Map<string, VaultEntry>()
    for (const e of entries) map.set(e.path, e)
    return map
  }, [entries])
  const showWorkspace = useMemo(() => shouldShowWorkspace(entries), [entries])

  return { entryLookup, showWorkspace, typeEntryMap }
}

function useSearchKeyboard({
  layout,
  open,
  onClose,
  handleSelect,
  resultsRef,
  selectedIndexRef,
  setSelectedIndex,
}: {
  layout: 'dialog' | 'sidebar'
  open: boolean
  onClose: () => void
  handleSelect: (result: SearchResult) => void
  resultsRef: React.MutableRefObject<SearchResult[]>
  selectedIndexRef: React.MutableRefObject<number>
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>
}) {
  const pressedKeysRef = useRef(new Set<string>())
  const recentKeydownRef = useRef<SearchKeydownRecord | null>(null)
  const handleKeyDown = useCallback(
    (e: SearchKeyboardEvent) => {
    if (layout === 'sidebar' && e.target instanceof Element && !e.target.closest('[data-search-layout="sidebar"]')) return
    const action = resolveSearchKeyboardAction(e.key)
    if (!action) return

    e.preventDefault()
    e.stopImmediatePropagation?.()
    e.stopPropagation?.()
    if (!shouldHandleKeydown(e, pressedKeysRef.current, handledSearchKeyboardEvents, recentKeydownRef)) return

      performSearchKeyboardAction(action, {
        handleSelect,
        onClose,
        resultsRef,
        selectedIndexRef,
        setSelectedIndex,
      })
    },
    [handleSelect, layout, onClose, resultsRef, selectedIndexRef, setSelectedIndex],
  )

  const handleKeyUp = useCallback((e: { key: string }) => {
    if (resolveSearchKeyboardAction(e.key)) pressedKeysRef.current.delete(e.key)
  }, [])

  useSearchKeyboardDocumentListeners({
    handleKeyDown,
    handleKeyUp,
    open,
    pressedKeysRef,
  })
}

function useSearchPanelController({ open, vaultPath, entries, onSelectNote, onClose, initialQuery = '', onQueryChange, layout = 'dialog', mode = 'all' }: SearchPanelProps) {
  const searchVaultPaths = useMemo(() => searchVaultPathsForEntries(entries, vaultPath), [entries, vaultPath])
  const { query, setQuery, results, selectedIndex, setSelectedIndex, loading, elapsedMs } = useUnifiedSearch(
    searchVaultPaths,
    open && mode !== 'file',
    initialQuery,
  )
  const [scope, setScope] = useState<SearchScope>(mode === 'file' ? 'title' : mode === 'text' ? 'content' : 'all')
  const [typeFilter, setTypeFilter] = useState('all')

  useEffect(() => {
    onQueryChange?.(query)
  }, [onQueryChange, query])

  const entryLookup = useMemo(() => {
    const map = new Map<string, VaultEntry>()
    for (const entry of entries) map.set(entry.path, entry)
    return map
  }, [entries])
  const queryParts = useMemo(() => parseSearchQuery(query), [query])
  const typeOptions = useMemo(() => {
    const types = [...new Set(entries.map((entry) => entry.isA).filter((type): type is string => Boolean(type)))]
    return types.sort((a, b) => a.localeCompare(b))
  }, [entries])
  const fileResults = useMemo<SearchResult[]>(() => {
    if (mode !== 'file' || !query.trim()) return []
    return entries.filter((entry) => {
      const name = `${entry.title}\n${entry.filename}`.toLocaleLowerCase()
      return queryParts.include.every((term) => name.includes(term))
        && queryParts.exclude.every((term) => !name.includes(term))
    }).map((entry) => ({
      path: entry.path,
      title: entry.title,
      snippet: '',
      score: 1,
      noteType: entry.isA,
    }))
  }, [entries, mode, query, queryParts])
  const filteredResults = useMemo(
    () => mode === 'file' ? fileResults :
      results.filter((result) => {
        const entry = entryLookup.get(result.path)
        if (typeFilter !== 'all' && entry?.isA !== typeFilter) return false
        return matchesSearchScope(result, entry, queryParts, scope)
      }),
    [entryLookup, fileResults, mode, queryParts, results, scope, typeFilter],
  )

  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const { resultsRef, selectedIndexRef } = useSearchSelectionRefs(filteredResults, selectedIndex)

  useEffect(() => {
    setSelectedIndex(0)
  }, [query, scope, typeFilter, setSelectedIndex])

  useEffect(() => {
    scrollSelectedHTMLChildIntoView(listRef.current, selectedIndex)
  }, [open, selectedIndex])

  const handleSelect = useCallback(
    (result: SearchResult) => {
      const entry = entries.find((e) => e.path === result.path)
    if (entry) {
      onSelectNote(entry)
      if (layout === 'dialog') onClose()
    }
    },
    [entries, layout, onClose, onSelectNote],
  )

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 50)
    return () => clearTimeout(timer)
  }, [open])

  useSearchKeyboard({
    layout,
    open,
    onClose,
    handleSelect,
    resultsRef,
    selectedIndexRef,
    setSelectedIndex,
  })
  const entryData = useSearchEntryData(entries)

  return {
    elapsedMs,
    handleSelect,
    inputRef,
    listRef,
    loading,
    query,
    queryParts,
    results: filteredResults,
    totalResults: mode === 'file' ? fileResults.length : results.length,
    scope,
    setScope,
    typeFilter,
    setTypeFilter,
    typeOptions,
    selectedIndex,
    setQuery,
    setSelectedIndex,
    ...entryData,
  }
}

const DIALOG_FOCUSABLE_SELECTOR = [
  'input:not([disabled])',
  'button:not([disabled])',
  '[role="option"]:not([aria-disabled="true"])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * The centered search dialog is modal: Tab cycles inside it, and closing it
 * without picking a result hands focus back to the control that opened it.
 */
function useModalDialogFocus(open: boolean, layout: SearchPanelProps['layout'], panelRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!open || layout !== 'dialog') return undefined
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => {
      // Selecting a result moves focus into the opened note; only a dismissed
      // dialog leaves focus on <body>, and that is when the opener gets it back.
      if (!opener || !document.contains(opener)) return
      const active = document.activeElement
      if (active === document.body || active === null) opener.focus()
    }
  }, [layout, open])

  const handleTab = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || layout !== 'dialog') return
    const panel = panelRef.current
    if (!panel) return
    const focusable = [...panel.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR)].filter(
      (element) => element.tabIndex >= 0 && !element.hidden && element.getAttribute('aria-hidden') !== 'true',
    )
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement
    const outside = !panel.contains(active)
    if (event.shiftKey && (active === first || outside)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || outside)) {
      event.preventDefault()
      first.focus()
    }
  }, [layout, panelRef])

  return handleTab
}

export function SearchPanel({ open, vaultPath, entries, onSelectNote, onClose, initialQuery, onQueryChange, layout = 'dialog', mode = 'all', locale = 'en' }: SearchPanelProps) {
  const dateDisplayFormat = useDateDisplayFormat()
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const handleDialogTab = useModalDialogFocus(open, layout, panelRef)
  const {
        elapsedMs,
        entryLookup,
        handleSelect,
        inputRef,
        listRef,
        loading,
        query,
        queryParts,
        results,
        totalResults,
        scope,
        setScope,
        typeFilter,
        setTypeFilter,
        typeOptions,
        selectedIndex,
        setQuery,
        setSelectedIndex,
        showWorkspace,
        typeEntryMap,
      } = useSearchPanelController({
        open,
        vaultPath,
        entries,
        onSelectNote,
        onClose,
        initialQuery,
        onQueryChange,
        layout,
        mode,
      })
      const handleResultHover = useCallback(
        (index: number, event: React.MouseEvent<HTMLDivElement>) => {
        if (shouldApplySearchResultHover(event)) setSelectedIndex(index)
        },
        [setSelectedIndex],
      )
      const searchPlaceholder = mode === 'file' ? translate(locale, 'search.filePlaceholder') : translate(locale, 'search.placeholder')

      useEffect(() => {
        if (!open) return
        const root = rootRef.current
        if (!root) return

        const handleRootClick = (event: MouseEvent) => {
          if (event.target === root) onClose()
        }

        root.addEventListener('click', handleRootClick)
        return () => root.removeEventListener('click', handleRootClick)
      }, [open, onClose])

      if (!open) return null

      if (layout === 'sidebar') {
        return (
          <div data-testid="sidebar-search-panel" data-search-layout="sidebar" className="flex h-full min-h-0 flex-col bg-[var(--surface-sidebar)]">
            <SearchInput ref={inputRef} query={query} loading={loading} onChange={setQuery} onClear={() => setQuery('')} locale={locale} placeholder={searchPlaceholder} compact />
            {mode !== 'file' && (
              <SearchFilterBar
                locale={locale}
                scope={scope}
                onScopeChange={setScope}
                typeFilter={typeFilter}
                onTypeFilterChange={setTypeFilter}
                typeOptions={typeOptions}
                compact
              />
            )}
            <SearchContent
              query={query}
              queryParts={queryParts}
              results={results}
              totalCount={totalResults}
              selectedIndex={selectedIndex}
              loading={loading}
              elapsedMs={elapsedMs}
              entryLookup={entryLookup}
              typeEntryMap={typeEntryMap}
              showWorkspace={showWorkspace}
              dateDisplayFormat={dateDisplayFormat}
              locale={locale}
              listRef={listRef}
              onSelect={handleSelect}
              onHover={handleResultHover}
              compact
              fileOnly={mode === 'file'}
            />
            <SearchFooter locale={locale} layout={layout} compact />
          </div>
        )
      }

      return (
        <div ref={rootRef} className="fixed inset-0 z-[1000] flex justify-center bg-[var(--shadow-dialog)] pt-[12vh]">
          <button
            type="button"
            aria-label={translate(locale, 'search.close')}
            className="absolute inset-0 z-0 cursor-default border-0 bg-transparent p-0"
            onClick={onClose}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={searchPlaceholder}
            onKeyDown={handleDialogTab}
            className="relative z-10 flex max-h-[76vh] w-[720px] max-w-[94vw] flex-col self-start overflow-hidden rounded-xl border border-[var(--border-dialog)] bg-popover shadow-[0_8px_32px_var(--shadow-dialog)]"
          >
            <SearchInput ref={inputRef} query={query} loading={loading} onChange={setQuery} onClear={() => setQuery('')} locale={locale} placeholder={searchPlaceholder} />
            {mode !== 'file' && (
              <SearchFilterBar
                locale={locale}
                scope={scope}
                onScopeChange={setScope}
                typeFilter={typeFilter}
                onTypeFilterChange={setTypeFilter}
                typeOptions={typeOptions}
              />
            )}
            <SearchContent
              query={query}
              queryParts={queryParts}
              results={results}
              totalCount={totalResults}
              selectedIndex={selectedIndex}
              loading={loading}
              elapsedMs={elapsedMs}
              entryLookup={entryLookup}
              typeEntryMap={typeEntryMap}
              showWorkspace={showWorkspace}
              dateDisplayFormat={dateDisplayFormat}
              locale={locale}
              listRef={listRef}
              onSelect={handleSelect}
              onHover={handleResultHover}
              fileOnly={mode === 'file'}
            />
            <SearchFooter locale={locale} layout={layout} />
          </div>
        </div>
      )
    }

    interface SearchInputProps {
      query: string
      loading: boolean
      onChange: (value: string) => void
      onClear: () => void
      locale: AppLocale
      compact?: boolean
      placeholder?: string
    }

    const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
      { query, loading, onChange, onClear, locale, compact = false, placeholder },
      ref,
    ) {
        return (
          <div className={cn('flex items-center gap-3 border-b border-border px-4 py-3', compact && 'gap-2 px-3 py-2')}>
          <svg
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-muted-foreground"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <Input
              ref={ref}
              className={cn('flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground', compact && 'text-[13px]')}
              type="text"
              placeholder={placeholder ?? translate(locale, 'search.placeholder')}
              aria-label={placeholder ?? translate(locale, 'search.placeholder')}
              value={query}
            onChange={(e) => onChange(e.target.value)}
            />
            {loading && (
              <svg
                aria-hidden="true"
                className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                data-testid="search-spinner"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
            {query && !loading && (
              <button
                type="button"
                aria-label={translate(locale, 'search.clear')}
                onClick={onClear}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )
    })

    interface SearchFilterBarProps {
      locale: AppLocale
      scope: SearchScope
      onScopeChange: (scope: SearchScope) => void
      typeFilter: string
      onTypeFilterChange: (type: string) => void
      typeOptions: string[]
      compact?: boolean
    }

    function SearchFilterBar({ locale, scope, onScopeChange, typeFilter, onTypeFilterChange, typeOptions, compact = false }: SearchFilterBarProps) {
      const scopes: Array<{ value: SearchScope; labelKey: 'search.scopeAll' | 'search.scopeTitle' | 'search.scopeContent' }> = [
        { value: 'all', labelKey: 'search.scopeAll' },
        { value: 'title', labelKey: 'search.scopeTitle' },
        { value: 'content', labelKey: 'search.scopeContent' },
      ]
      const typeItems = [{ value: 'all', label: translate(locale, 'search.typeAll') }, ...typeOptions.map((type) => ({ value: type, label: type }))]

      return (
        <div className={cn('flex items-center gap-3 border-b border-border/60 px-4 py-2', compact && 'flex-wrap gap-2 px-3 py-2')}>
          <span className={cn('shrink-0 text-[11px] font-medium text-muted-foreground', compact && 'hidden')}>{translate(locale, 'search.scopeLabel')}</span>
          <div className="flex items-center rounded-md bg-[var(--state-hover-subtle)] p-0.5" aria-label={translate(locale, 'search.scopeLabel')}>
            {scopes.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={scope === item.value}
                onClick={() => onScopeChange(item.value)}
                className={cn(
                  'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  scope === item.value ? 'bg-popover text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {translate(locale, item.labelKey)}
              </button>
            ))}
          </div>
          {typeOptions.length > 1 && (
            <label className={cn('flex min-w-0 items-center gap-2 text-[11px] font-medium text-muted-foreground', compact && 'w-full justify-between')}>
              <span className="shrink-0">{translate(locale, 'search.typeLabel')}</span>
              <Select<string> items={typeItems} value={typeFilter} onValueChange={(next) => { if (next !== null) onTypeFilterChange(next) }}>
                <SelectTrigger
                  aria-label={translate(locale, 'search.typeLabel')}
                  className="flex h-7 min-w-28 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px]"
                  data-testid="search-type-filter"
                >
                  <SelectValue />
                  <CaretDown className="size-3.5 opacity-50" aria-hidden="true" />
                </SelectTrigger>
                <SelectContent align="start" className="z-[12000] max-h-64 min-w-36 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                  {typeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value} label={item.label} className="flex w-full cursor-default items-center rounded-sm py-1.5 pl-2 pr-8 text-xs outline-none data-[highlighted]:bg-accent">
                      {item.label}
                      <SelectItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
                        <Check size={12} aria-hidden="true" />
                      </SelectItemIndicator>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          )}
          <span className="ml-auto hidden truncate text-[10px] text-muted-foreground/60 lg:block">{translate(locale, 'search.syntaxHint')}</span>
        </div>
      )
    }

    function SearchFooter({ locale, layout = 'dialog', compact = false }: { locale: AppLocale; layout?: SearchPanelProps['layout']; compact?: boolean }) {
      // The docked view is what the find-in-vault chord opens, so only it shows
      // the chord; the centered dialog is reached from the titlebar trigger and
      // has no chord of its own.
      const shortcut = layout === 'sidebar' ? getAppCommandShortcutDisplay(APP_COMMAND_IDS.editFindInVault) : undefined
      return (
        <div className={cn('flex items-center justify-between gap-3 border-t border-border/60 py-2 text-[10px] text-muted-foreground/60', compact ? 'px-3' : 'px-4')}>
          <span>{translate(locale, 'search.keyboardHint')}</span>
          {shortcut && <span className="font-mono">{shortcut}</span>}
        </div>
      )
    }

    interface SearchContentProps {
      query: string
      queryParts: SearchQueryParts
      results: SearchResult[]
      totalCount: number
      selectedIndex: number
      loading: boolean
      elapsedMs: number | null
      entryLookup: Map<string, VaultEntry>
      typeEntryMap: Record<string, VaultEntry>
      showWorkspace: boolean
      dateDisplayFormat: DateDisplayFormat
      locale: AppLocale
      listRef: React.RefObject<HTMLDivElement | null>
      onSelect: (result: SearchResult) => void
      onHover: (index: number, event: React.MouseEvent<HTMLDivElement>) => void
      compact?: boolean
      fileOnly?: boolean
    }

    interface SearchResultRowProps {
      result: SearchResult
      entry: VaultEntry | undefined
      selected: boolean
      index: number
      typeEntryMap: Record<string, VaultEntry>
      showWorkspace: boolean
      dateDisplayFormat: DateDisplayFormat
      terms: string[]
      onHover: (index: number, event: React.MouseEvent<HTMLDivElement>) => void
      compact?: boolean
      fileOnly?: boolean
    }

    interface SearchResultPresentation {
      TypeIcon: ReturnType<typeof getTypeIcon>
      icon?: string | null
      noteType: string | null
      snippet: string
      subtitle: string | null
      title: string
      typeColor?: string
      workspace: VaultEntry['workspace'] | null
    }

    function resolveSearchResultPresentation({
      result,
      entry,
      typeEntryMap,
      showWorkspace,
      dateDisplayFormat,
    }: Pick<
      SearchResultRowProps,
      'result' | 'entry' | 'typeEntryMap' | 'showWorkspace' | 'dateDisplayFormat'
    >): SearchResultPresentation {
      const isA = entry?.isA ?? result.noteType
      const noteType = isA || null
      const typeEntry = typeEntryMap[isA ?? '']

      return {
        TypeIcon: getTypeIcon(isA ?? null, typeEntry?.icon),
        icon: entry?.icon,
        noteType,
        snippet: result.snippet || entry?.snippet || '',
        subtitle: entry ? formatSearchSubtitle(entry, dateDisplayFormat) : null,
        title: entry?.title ?? result.title,
        typeColor: resolveSearchResultTypeColor(noteType, isA, typeEntry),
        workspace: resolveSearchResultWorkspace(showWorkspace, entry),
      }
    }

    function resolveSearchResultTypeColor(
      noteType: string | null,
      isA: string | null,
      typeEntry: VaultEntry | undefined,
    ): string | undefined {
      return noteType ? getTypeColor(isA, typeEntry?.color) : undefined
    }

    function resolveSearchResultWorkspace(
      showWorkspace: boolean,
      entry: VaultEntry | undefined,
    ): VaultEntry['workspace'] | null {
      return showWorkspace ? (entry?.workspace ?? null) : null
    }

    function SearchResultRow(options: SearchResultRowProps) {
      const { result, entry, selected, index, typeEntryMap, showWorkspace, dateDisplayFormat, terms, onHover, compact = false, fileOnly = false } = options
      const presentation = resolveSearchResultPresentation({
        result,
        entry,
        typeEntryMap,
        showWorkspace,
        dateDisplayFormat,
      })

      return (
        <ListboxItem
          value={result.path}
          className={(state) =>
            cn(
              'w-full cursor-pointer border-0 bg-transparent px-4 py-3 text-left transition-colors',
              compact && 'px-3 py-2',
              state.selected || selected ? 'bg-accent' : 'hover:bg-secondary',
            )
          }
          onMouseMove={(event) => onHover(index, event)}
        >
          <div className="flex items-center gap-2">
            {createElement(presentation.TypeIcon, {
              width: 14,
              height: 14,
              className: 'shrink-0',
              style: { color: presentation.typeColor ?? 'var(--muted-foreground)' },
            })}
            <SearchResultTitle icon={presentation.icon} title={presentation.title} />
            <SearchResultTypeLabel noteType={compact ? null : presentation.noteType} />
            {!compact && <WorkspaceInitialsBadge workspace={presentation.workspace} testId="search-result-workspace-badge" />}
          </div>
          {!fileOnly && <SearchResultSnippet snippet={presentation.snippet} terms={terms} />}
          {!fileOnly && <SearchResultSubtitle subtitle={presentation.subtitle} />}
        </ListboxItem>
      )
    }

    function SearchResultTitle({ icon, title }: { icon?: string | null; title: string }) {
      return (
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
          <NoteTitleIcon icon={icon} size={14} className="mr-1" />
          {title}
        </span>
      )
    }

    function SearchResultSnippet({ snippet, terms }: { snippet: string; terms: string[] }) {
      const compact = snippet.replace(/\s+/g, ' ').trim()
      if (!compact) return null
      return (
        <p className="mt-1 line-clamp-2 pl-[22px] text-[12px] leading-5 text-muted-foreground">
          {highlightTerms(compact, terms)}
        </p>
      )
    }

    function SearchResultTypeLabel({ noteType }: { noteType: string | null }) {
      return noteType ? <span className="shrink-0 text-[11px] text-muted-foreground/70">{noteType}</span> : null
    }

    function SearchResultSubtitle({ subtitle }: { subtitle: string | null }) {
      return subtitle ? <p className="mt-0.5 pl-[22px] text-[11px] text-muted-foreground">{subtitle}</p> : null
    }

    function SearchIdleMessage({ locale }: { locale: AppLocale }) {
      return (
        <div className="px-4 py-10 text-center">
          <p className="text-[13px] text-muted-foreground">{translate(locale, 'search.idleTitle')}</p>
          <p className="mt-2 text-[11px] text-muted-foreground/60">{translate(locale, 'search.idleHint')}</p>
        </div>
      )
    }

    function SearchLoadingMessage({ locale }: { locale: AppLocale }) {
      return <div className="px-4 py-10 text-center text-[13px] text-muted-foreground">{translate(locale, 'search.loading')}</div>
    }

    function SearchNoResultsMessage({ locale }: { locale: AppLocale }) {
      return (
        <div className="px-4 py-10 text-center">
          <p className="text-[13px] text-muted-foreground">{translate(locale, 'search.noResults')}</p>
        </div>
      )
    }

    function SearchResultsHeader({ count, totalCount, elapsedMs, locale }: { count: number; totalCount: number; elapsedMs: number | null; locale: AppLocale }) {
      const label = totalCount === count
        ? translate(locale, count === 1 ? 'search.resultOne' : 'search.results', { count })
        : translate(locale, 'search.filteredResults', { count, total: totalCount })
      return (
        <div className="border-b border-border/50 px-4 py-1.5">
          <span className="text-[11px] text-muted-foreground">
            {label}
            {elapsedMs !== null ? ` · ${elapsedMs}ms` : ''}
          </span>
        </div>
      )
    }

    function SearchContent(options: SearchContentProps) {
      const {
        query,
        queryParts,
        results,
        totalCount,
        selectedIndex,
        loading,
        elapsedMs,
        entryLookup,
        typeEntryMap,
        showWorkspace,
        dateDisplayFormat,
        locale,
        listRef,
        onSelect,
        onHover,
        compact = false,
        fileOnly = false,
  } = options
  const hasQuery = query.trim().length > 0
  const hasResults = results.length > 0
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {!hasQuery && (fileOnly ? <div className="px-4 py-10 text-center text-[13px] text-muted-foreground">{translate(locale, 'search.filePlaceholder')}</div> : <SearchIdleMessage locale={locale} />)}
      {hasQuery && !hasResults && loading && <SearchLoadingMessage locale={locale} />}
      {hasQuery && !hasResults && !loading && <SearchNoResultsMessage locale={locale} />}
      {hasResults && (
        <>
          <SearchResultsHeader count={results.length} totalCount={totalCount} elapsedMs={elapsedMs} locale={locale} />
          <Listbox
            ref={listRef}
            aria-label={translate(locale, 'search.idleTitle')}
            activation="manual"
            value={results[selectedIndex]?.path ?? null}
            onValueChange={(path) => {
              const result = results.find((candidate) => candidate.path === path)
              if (result) onSelect(result)
            }}
          >
            {results.map((result, i) => (
              <SearchResultRow
                key={result.path}
                result={result}
                entry={entryLookup.get(result.path)}
                selected={i === selectedIndex}
                index={i}
                typeEntryMap={typeEntryMap}
                showWorkspace={showWorkspace}
                dateDisplayFormat={dateDisplayFormat}
                terms={queryParts.include}
                onHover={onHover}
                compact={compact}
                fileOnly={fileOnly}
              />
            ))}
          </Listbox>
        </>
      )}
    </div>
  )
}

function shouldApplySearchResultHover(event: React.MouseEvent<HTMLDivElement>): boolean {
  return event.movementX !== 0 || event.movementY !== 0
}
