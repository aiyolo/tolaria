import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type SVGAttributes,
} from 'react'
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from '@ui-sdk/react/autocomplete'
import type { VaultEntry, WorkspaceIdentity } from '../types'
import { getTypeColor, getTypeLightColor } from '../utils/typeColors'
import { getTypeIcon } from './NoteItem'
import { NoteTitleIcon } from './NoteTitleIcon'
import { WorkspaceInitialsBadge } from './WorkspaceInitialsBadge'
import './WikilinkSuggestionMenu.css'

const MIN_QUERY_LENGTH = 2
const MAX_RESULTS = 10

interface NoteAutocompleteProps {
  entries: VaultEntry[]
  typeEntryMap: Record<string, VaultEntry>
  value: string
  onChange: (value: string) => void
  onSelect: (noteTitle: string) => void
  onEscape?: () => void
  placeholder?: string
  autoFocus?: boolean
  testId?: string
}

interface MatchedEntry {
  title: string
  noteIcon: string | null
  noteType?: string
  typeColor?: string
  typeLightColor?: string
  TypeIcon?: ComponentType<SVGAttributes<SVGSVGElement>>
  workspace?: WorkspaceIdentity | null
}

function entryMatchesQuery(entry: VaultEntry, lowerQuery: string): boolean {
  return (
    entry.title.toLowerCase().includes(lowerQuery) ||
    entry.aliases.some((alias) => alias.toLowerCase().includes(lowerQuery))
  )
}

function shouldShowWorkspaceBadge(entries: VaultEntry[]): boolean {
  return new Set(entries.map((entry) => entry.workspace?.alias).filter(Boolean)).size > 1
}

function buildMatchedEntry(
  entry: VaultEntry,
  typeEntryMap: Record<string, VaultEntry>,
  showWorkspace: boolean,
): MatchedEntry {
  return {
    title: entry.title,
    noteIcon: entry.icon,
    ...matchedEntryType(entry, typeEntryMap),
    workspace: showWorkspace ? (entry.workspace ?? null) : null,
  }
}

function matchedEntryType(
  entry: VaultEntry,
  typeEntryMap: Record<string, VaultEntry>,
): Pick<MatchedEntry, 'noteType' | 'typeColor' | 'typeLightColor' | 'TypeIcon'> {
  const noteType = entry.isA || undefined
  if (!noteType) return {}
  const typeEntry = Reflect.get(typeEntryMap, noteType) as VaultEntry | undefined
  return {
    noteType,
    typeColor: getTypeColor(noteType, typeEntry?.color),
    typeLightColor: getTypeLightColor(noteType, typeEntry?.color),
    TypeIcon: getTypeIcon(noteType, typeEntry?.icon),
  }
}

function matchEntries(entries: VaultEntry[], typeEntryMap: Record<string, VaultEntry>, query: string): MatchedEntry[] {
  if (query.length < MIN_QUERY_LENGTH) return []
  const lowerQuery = query.toLowerCase()
  const showWorkspace = shouldShowWorkspaceBadge(entries)
  return entries
    .filter((entry) => entryMatchesQuery(entry, lowerQuery))
    .slice(0, MAX_RESULTS)
    .map((entry) => buildMatchedEntry(entry, typeEntryMap, showWorkspace))
}

function isComposingKeyboardEvent(event: KeyboardEvent<HTMLInputElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229 || event.key === 'Process'
}

export function NoteAutocomplete(options: NoteAutocompleteProps) {
  const { entries, typeEntryMap, value, onChange, onSelect, onEscape, placeholder, autoFocus, testId } = options
  const [open, setOpen] = useState(false)
  const composingRef = useRef(false)
  const escapeHandledRef = useRef(false)
  const submitHandledRef = useRef(false)

  const matches = useMemo(
    () => (open ? matchEntries(entries, typeEntryMap, value) : []),
    [entries, typeEntryMap, value, open],
  )

  const handleValueChange = useCallback(
    (next: string, details: { reason?: string }) => {
      if (details.reason === 'item-press') {
        if (composingRef.current) return
        onSelect(next)
      } else onChange(next)
    },
    [onChange, onSelect],
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (isComposingKeyboardEvent(event)) return
      if (event.key === 'Escape') {
        escapeHandledRef.current = true
        onEscape?.()
        return
      }
      if (event.key === 'Enter' && (!open || matches.length === 0)) {
        submitHandledRef.current = true
        onSelect(value)
      }
    },
    [matches.length, onEscape, onSelect, open, value],
  )

  return (
    <Autocomplete
      value={value}
      onValueChange={handleValueChange}
      open={open}
      onOpenChange={(next, details) => {
        setOpen(next)
        if (!next && details.reason === 'escape-key' && !escapeHandledRef.current) onEscape?.()
        escapeHandledRef.current = false
      }}
      filter={false}
      loop
      onSubmit={(text) => {
        if (composingRef.current) return
        if (submitHandledRef.current) {
          submitHandledRef.current = false
          return
        }
        onSelect(text)
      }}
    >
      <AutocompleteInput
        autoFocus={autoFocus}
        className="h-7 flex-1 rounded border border-border bg-transparent px-2 py-0.5 text-xs text-foreground shadow-none focus-visible:ring-1"
        placeholder={placeholder}
        aria-label={placeholder ?? 'Note title'}
        data-testid={testId}
        onFocus={() => setOpen(true)}
        onCompositionStart={() => { composingRef.current = true }}
        onCompositionEnd={() => { composingRef.current = false }}
        onKeyDown={handleKeyDown}
      />
      <AutocompleteContent
        className="wikilink-menu"
        style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 2, minWidth: 'auto' }}
      >
        {matches.length > 0 && (
          <AutocompleteList>
            {matches.map((item) => (
              <AutocompleteItem
                key={item.title}
                value={item.title}
                label={item.title}
                className={(state) =>
                  `wikilink-menu__item${state.highlighted ? ' wikilink-menu__item--selected' : ''}`
                }
              >
                <span
                  className="wikilink-menu__title"
                  style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}
                >
                  {item.TypeIcon && <item.TypeIcon width={14} height={14} style={{ color: item.typeColor, flexShrink: 0 }} />}
                  <NoteTitleIcon icon={item.noteIcon} size={14} />
                  {item.title}
                </span>
                {item.noteType && (
                  <span
                    className="wikilink-menu__type"
                    style={{
                      color: item.typeColor,
                      backgroundColor: item.typeLightColor,
                      borderRadius: 9999,
                      padding: '1px 8px',
                    }}
                  >
                    {item.noteType}
                  </span>
                )}
                <WorkspaceInitialsBadge workspace={item.workspace} testId="note-autocomplete-workspace-badge" />
              </AutocompleteItem>
            ))}
          </AutocompleteList>
        )}
      </AutocompleteContent>
    </Autocomplete>
  )
}
