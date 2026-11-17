import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NoteList } from './NoteList'
import type { ModifiedFile, SidebarSelection, VaultEntry } from '../types'
import { allSelection, mockEntries, renderNoteList } from '../test-utils/noteListTestUtils'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const changesSelection: SidebarSelection = { kind: 'filter', filter: 'changes' }

function changeFile(
  entry: VaultEntry,
  status: ModifiedFile['status'],
  overrides: Partial<ModifiedFile> = {},
): ModifiedFile {
  return {
    path: entry.path,
    relativePath: entry.path.replace('/Users/luca/Laputa/', ''),
    status,
    ...overrides,
  }
}

const modifiedFiles = [
  changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
  changeFile(mockEntries[1], 'modified', { addedLines: 5, deletedLines: 2 }),
]

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true })
}

describe('NoteList changes view', () => {
  it('shows only modified notes in changes view with note titles and filenames', () => {
    renderNoteList({ selection: changesSelection, modifiedFiles })
    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.getByText('26q1-laputa-app.md')).toBeInTheDocument()
    expect(screen.getByText('facebook-ads-strategy.md')).toBeInTheDocument()
    expect(screen.queryByText('Matteo Cellini')).not.toBeInTheDocument()
    expect(screen.queryByText('Kickoff Meeting')).not.toBeInTheDocument()
  })

  it('shows the changes header title', () => {
    renderNoteList({ selection: changesSelection, modifiedFiles })
    expect(screen.getByText('Changes')).toBeInTheDocument()
  })

  it('shows a repository selector in changes view when multiple repositories are available', () => {
    renderNoteList({
      selection: changesSelection,
      modifiedFiles,
      gitRepositories: [
        { path: '/default', label: 'Default', defaultForNewNotes: true },
        { path: '/work', label: 'Work', defaultForNewNotes: false },
      ],
      selectedGitRepositoryPath: '/work',
      onGitRepositoryChange: vi.fn(),
    })

    expect(screen.getByTestId('changes-repository-select')).toBeInTheDocument()
    expect(screen.getByText('Work')).toBeInTheDocument()
  })

  it('shows an empty state when no modified files exist', () => {
    renderNoteList({ selection: changesSelection, modifiedFiles: [] })
    expect(screen.getByText('No pending changes')).toBeInTheDocument()
  })

  it('updates the list when modifiedFiles changes', () => {
    const { rerender, props } = renderNoteList({ selection: changesSelection, modifiedFiles })
    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()

    rerender(<NoteList {...props} modifiedFiles={[modifiedFiles[0]]} />)
    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.queryByText('Facebook Ads Strategy')).not.toBeInTheDocument()
  })

  it('uses modifiedFiles for filtering even when getNoteStatus is also provided', () => {
    const getNoteStatus = (path: string) => modifiedFiles.some((file) => file.path === path) ? 'modified' as const : 'clean' as const
    renderNoteList({ selection: changesSelection, modifiedFiles, getNoteStatus })

    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.queryByText('matteo-cellini.md')).not.toBeInTheDocument()
  })

  it('matches entries by relative path suffix across machines', () => {
    const crossMachineEntries: VaultEntry[] = mockEntries.map((entry) => ({
      ...entry,
      path: entry.path.replace('/Users/luca/Laputa', '/Users/other-machine/OtherVault'),
    }))

    renderNoteList({
      entries: crossMachineEntries,
      selection: changesSelection,
      modifiedFiles,
    })

    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.getByText('Facebook Ads Strategy')).toBeInTheDocument()
    expect(screen.queryByText('matteo-cellini.md')).not.toBeInTheDocument()
  })

  it('shows the load error when modifiedFilesError is set', () => {
    renderNoteList({
      selection: changesSelection,
      modifiedFiles: [],
      modifiedFilesError: 'git status failed: not a git repository',
    })

    expect(screen.getByText(/Failed to load changes/)).toBeInTheDocument()
    expect(screen.getByText(/git status failed/)).toBeInTheDocument()
  })

  it('shows untracked notes alongside modified notes', () => {
    const mixedFiles = [
      changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
      changeFile(mockEntries[2], 'untracked', { addedLines: 3 }),
    ]

    renderNoteList({ selection: changesSelection, modifiedFiles: mixedFiles })
    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.getByText('Matteo Cellini')).toBeInTheDocument()
    expect(screen.queryByText('Facebook Ads Strategy')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('change-stat-added').map((node) => node.textContent)).toEqual(
      expect.arrayContaining(['+42', '+3']),
    )
  })

  it('shows change-status icons for each modified file', () => {
    const mixedFiles = [
      changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
      changeFile(mockEntries[2], 'untracked', { addedLines: 3 }),
    ]

    renderNoteList({ selection: changesSelection, modifiedFiles: mixedFiles })
    expect(screen.getAllByTestId('change-status-icon')).toHaveLength(2)
  })

  it('shows deleted notes as rows when files are deleted', () => {
    const filesWithDeleted = [
      changeFile(mockEntries[0], 'modified', { addedLines: 42, deletedLines: 7 }),
      { path: '/Users/luca/Laputa/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      { path: '/Users/luca/Laputa/note/also-gone.md', relativePath: 'note/also-gone.md', status: 'deleted' as const, deletedLines: 2 },
    ]

    renderNoteList({ selection: changesSelection, modifiedFiles: filesWithDeleted })
    expect(screen.getByText('Build Laputa App')).toBeInTheDocument()
    expect(screen.getByText('Gone')).toBeInTheDocument()
    expect(screen.getByText('gone.md')).toBeInTheDocument()
    expect(screen.getByText('Also Gone')).toBeInTheDocument()
    expect(screen.getByText('also-gone.md')).toBeInTheDocument()
    expect(screen.queryByText(/notes? deleted/)).not.toBeInTheDocument()
  })

  it('renders deleted rows with dimmed strikethrough styling', () => {
    renderNoteList({
      selection: changesSelection,
      modifiedFiles: [
        { path: '/Users/luca/Laputa/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
    })

    expect(screen.getByText('Gone')).toHaveClass('line-through')
    expect(screen.getByText('Gone')).toHaveClass('opacity-70')
    expect(screen.getByTestId('change-stat-deleted')).toHaveTextContent('-5')
  })

  it('does not show a deleted banner in or outside changes view', () => {
    renderNoteList({ selection: changesSelection, modifiedFiles })
    expect(screen.queryByText(/notes? deleted/)).not.toBeInTheDocument()

    renderNoteList({
      selection: allSelection,
      modifiedFiles: [
        { path: '/Users/luca/Laputa/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
    })
    expect(screen.queryByText(/notes? deleted/)).not.toBeInTheDocument()
  })

  it('shows the discard context menu when onDiscardFile is provided', async () => {
    renderNoteList({ selection: changesSelection, modifiedFiles, onDiscardFile: vi.fn() })
    const noteItem = screen.getByText('Build Laputa App').closest('[class*="border-b"]')!
    await act(async () => {
      fireEvent.contextMenu(noteItem)
      await Promise.resolve()
    })

    expect(screen.getByTestId('changes-context-menu')).toBeVisible()
    expect(screen.getByTestId('discard-changes-button')).toBeVisible()
  })

  it('keeps the discard menu visible near the bottom-right viewport edge', async () => {
    setViewportSize(320, 180)
    renderNoteList({ selection: changesSelection, modifiedFiles, onDiscardFile: vi.fn() })
    const noteItem = screen.getByText('Build Laputa App').closest('[class*="border-b"]')!

    await act(async () => {
      fireEvent.contextMenu(noteItem, { clientX: 312, clientY: 176 })
      await Promise.resolve()
    })

    const menu = screen.getByTestId('changes-context-menu')
    expect(menu).toBeVisible()
    expect(menu).toHaveAttribute('data-anchor-x', '312')
    expect(menu).toHaveAttribute('data-anchor-y', '172')
  })

  it('shows the restore action for deleted rows in the context menu', async () => {
    renderNoteList({
      selection: changesSelection,
      modifiedFiles: [
        { path: '/Users/luca/Laputa/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
      onDiscardFile: vi.fn(),
    })

    const noteItem = screen.getByText('Gone').closest('[class*="border-b"]')!
    await act(async () => {
      fireEvent.contextMenu(noteItem)
      await Promise.resolve()
    })

    expect(screen.getByTestId('changes-context-menu')).toBeVisible()
    expect(screen.getByTestId('restore-note-button')).toBeVisible()
  })

  it('does not show a context menu when discard is unavailable', () => {
    renderNoteList({ selection: changesSelection, modifiedFiles })
    const noteItem = screen.getByText('Build Laputa App').closest('[class*="border-b"]')!
    fireEvent.contextMenu(noteItem)

    expect(screen.getByTestId('changes-context-menu')).not.toBeVisible()
  })

  it('shows the confirmation dialog after clicking discard changes', () => {
    renderNoteList({ selection: changesSelection, modifiedFiles, onDiscardFile: vi.fn() })
    const noteItem = screen.getByText('Build Laputa App').closest('[class*="border-b"]')!

    fireEvent.contextMenu(noteItem)
    fireEvent.click(screen.getByTestId('discard-changes-button'))

    const dialog = screen.getByTestId('discard-confirm-dialog')
    expect(dialog).toBeInTheDocument()
    expect(dialog.textContent).toContain('Build Laputa App')
  })

  it('opens the restore context-menu action from Shift+F10 on highlighted deleted rows', async () => {
    renderNoteList({
      selection: changesSelection,
      modifiedFiles: [
        { path: '/Users/luca/Laputa/note/gone.md', relativePath: 'note/gone.md', status: 'deleted' as const, deletedLines: 5 },
      ],
      onDiscardFile: vi.fn(),
    })

    const container = screen.getByTestId('note-list-container')
    await act(async () => {
      fireEvent.focus(container)
    })
    await act(async () => {
      fireEvent.keyDown(container, { key: 'F10', shiftKey: true })
      await Promise.resolve()
    })

    expect(screen.getByTestId('changes-context-menu')).toBeVisible()
    expect(screen.getByTestId('restore-note-button')).toBeVisible()
  })

  it('calls onDiscardFile with the relative path when discard is confirmed', async () => {
    const onDiscardFile = vi.fn().mockResolvedValue(undefined)
    renderNoteList({ selection: changesSelection, modifiedFiles, onDiscardFile })

    const noteItem = screen.getByText('Build Laputa App').closest('[class*="border-b"]')!
    act(() => {
      fireEvent.contextMenu(noteItem)
    })
    act(() => {
      fireEvent.click(screen.getByTestId('discard-changes-button'))
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('discard-confirm-button'))
      await Promise.resolve()
    })

    expect(onDiscardFile).toHaveBeenCalledWith('project/26q1-laputa-app.md')
  })

  it('does not call onDiscardFile when cancel is clicked', () => {
    const onDiscardFile = vi.fn()
    renderNoteList({ selection: changesSelection, modifiedFiles, onDiscardFile })

    const noteItem = screen.getByText('Build Laputa App').closest('[class*="border-b"]')!
    fireEvent.contextMenu(noteItem)
    fireEvent.click(screen.getByTestId('discard-changes-button'))
    fireEvent.click(screen.getByText('Cancel'))

    expect(onDiscardFile).not.toHaveBeenCalled()
  })
})
