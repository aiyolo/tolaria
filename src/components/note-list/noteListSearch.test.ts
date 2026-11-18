import { describe, expect, it } from 'vitest'
import type { VaultEntry } from '../../types'
import { filterEntriesByNoteListQuery } from './noteListSearch'

function makeEntry(overrides: Partial<VaultEntry> & Pick<VaultEntry, 'path' | 'title'>): VaultEntry {
  return {
    filename: overrides.path.split('/').pop() ?? 'note.md',
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: 1,
    createdAt: 1,
    fileSize: 100,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    sidebarLabel: null,
    template: null,
    sort: null,
    view: null,
    visible: null,
    organized: false,
    favorite: false,
    favoriteIndex: null,
    listPropertiesDisplay: [],
    outgoingLinks: [],
    properties: {},
    hasH1: true,
    fileKind: 'markdown',
    ...overrides,
  }
}

describe('filterEntriesByNoteListQuery', () => {
  it('ranks an exact title match above a snippet-only match', () => {
    const snippetMatch = makeEntry({
      path: '/vault/command-palette.md',
      title: 'Command Palette',
      snippet: 'One of tolaria-principles is being keyboard-first.',
    })
    const titleMatch = makeEntry({
      path: '/vault/tolaria-principles.md',
      title: 'Principles',
      snippet: 'Tolaria is built on a few core principles.',
    })
    const entries = [snippetMatch, titleMatch]

    const result = filterEntriesByNoteListQuery(entries, 'Principles', {
      allEntries: entries,
      typeEntryMap: {},
    })

    expect(result.map((entry) => entry.path)).toEqual([titleMatch.path, snippetMatch.path])
  })

  it('keeps existing order for equally relevant title matches', () => {
    const first = makeEntry({ path: '/vault/first.md', title: 'Alpha Principles' })
    const second = makeEntry({ path: '/vault/second.md', title: 'Beta Principles' })
    const entries = [first, second]

    const result = filterEntriesByNoteListQuery(entries, 'Principles', {
      allEntries: entries,
      typeEntryMap: {},
    })

    expect(result.map((entry) => entry.path)).toEqual([first.path, second.path])
  })

  it('ranks a title match above a full-text-only match', () => {
    const fullTextMatch = makeEntry({ path: '/vault/body-match.md', title: 'Keyboard shortcuts' })
    const titleMatch = makeEntry({ path: '/vault/title-match.md', title: 'Principles overview' })
    const entries = [fullTextMatch, titleMatch]

    const result = filterEntriesByNoteListQuery(entries, 'Principles', {
      allEntries: entries,
      typeEntryMap: {},
      fullTextResultPaths: new Set(entries.map((entry) => entry.path)),
    })

    expect(result.map((entry) => entry.path)).toEqual([titleMatch.path, fullTextMatch.path])
  })
})
