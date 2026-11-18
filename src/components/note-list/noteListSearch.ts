import type { VaultEntry } from '../../types'
import type { DateDisplayFormat } from '../../utils/dateDisplay'
import type { RelationshipGroup } from '../../utils/noteListHelpers'
import { resolvePropertyChipLabels } from '../note-item/propertyChipValues'

interface NoteListSearchContext {
  allEntries: VaultEntry[]
  typeEntryMap: Record<string, VaultEntry>
  displayPropsOverride?: string[] | null
  dateDisplayFormat?: DateDisplayFormat
  fullTextResultPaths?: Set<string>
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase()
}

function searchableString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function resolveDisplayProps(
  entry: VaultEntry,
  typeEntryMap: Record<string, VaultEntry>,
  displayPropsOverride?: string[] | null,
): string[] {
  if (displayPropsOverride && displayPropsOverride.length > 0) return displayPropsOverride
  return typeEntryMap[entry.isA ?? '']?.listPropertiesDisplay ?? []
}

function resolveSearchableText(entry: VaultEntry, context: NoteListSearchContext): string[] {
  return [
    searchableString(entry.title),
    searchableString(entry.snippet),
    ...resolvePropertyChipLabels(
      entry,
      resolveDisplayProps(entry, context.typeEntryMap, context.displayPropsOverride),
      {
        allEntries: context.allEntries,
        typeEntryMap: context.typeEntryMap,
        dateDisplayFormat: context.dateDisplayFormat,
      },
    ),
  ]
}

export function matchesNoteListQuery(
  entry: VaultEntry,
  query: string,
  context: NoteListSearchContext,
): boolean {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return true
  if (context.fullTextResultPaths?.has(entry.path)) return true
  return resolveSearchableText(entry, context).some((value) => value.toLowerCase().includes(normalizedQuery))
}

const SEARCH_RELEVANCE = {
  exactTitle: 100,
  titlePrefix: 80,
  title: 60,
  exactSnippet: 40,
  snippet: 30,
  property: 20,
  fullText: 10,
} as const

function scoreTextMatch(value: string, normalizedQuery: string, exactScore: number, containsScore: number): number {
  const normalizedValue = value.toLowerCase()
  if (normalizedValue === normalizedQuery) return exactScore
  if (normalizedValue.startsWith(normalizedQuery)) return containsScore + 10
  if (normalizedValue.includes(normalizedQuery)) return containsScore
  return 0
}

function scoreNoteListMatch(
  entry: VaultEntry,
  normalizedQuery: string,
  context: NoteListSearchContext,
): number {
  const titleScore = scoreTextMatch(
    searchableString(entry.title),
    normalizedQuery,
    SEARCH_RELEVANCE.exactTitle,
    SEARCH_RELEVANCE.title,
  )
  if (titleScore > 0) return titleScore

  const snippetScore = scoreTextMatch(
    searchableString(entry.snippet),
    normalizedQuery,
    SEARCH_RELEVANCE.exactSnippet,
    SEARCH_RELEVANCE.snippet,
  )
  if (snippetScore > 0) return snippetScore

  const displayProps = resolveDisplayProps(entry, context.typeEntryMap, context.displayPropsOverride)
  const propertyLabels = resolvePropertyChipLabels(entry, displayProps, {
    allEntries: context.allEntries,
    typeEntryMap: context.typeEntryMap,
    dateDisplayFormat: context.dateDisplayFormat,
  })
  if (propertyLabels.some((label) => label.toLowerCase().includes(normalizedQuery))) {
    return SEARCH_RELEVANCE.property
  }

  return context.fullTextResultPaths?.has(entry.path) ? SEARCH_RELEVANCE.fullText : 0
}

export function filterEntriesByNoteListQuery(
  entries: VaultEntry[],
  query: string,
  context: NoteListSearchContext,
): VaultEntry[] {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return entries
  return entries
    .map((entry, index) => ({ entry, index, score: scoreNoteListMatch(entry, normalizedQuery, context) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.entry)
}

export function filterGroupsByNoteListQuery(
  groups: RelationshipGroup[],
  query: string,
  context: NoteListSearchContext,
): RelationshipGroup[] {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return groups
  return groups
    .map((group) => ({
      ...group,
      entries: filterEntriesByNoteListQuery(group.entries, normalizedQuery, context),
    }))
}
