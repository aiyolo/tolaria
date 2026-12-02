import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { VaultEntry } from '../types'
import { NoteTabBar } from './NoteTabBar'

function entry(path: string, title: string): VaultEntry {
  return {
    path,
    filename: path.split('/').at(-1) ?? path,
    title,
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: null,
    archived: false,
    modifiedAt: null,
    createdAt: null,
    fileSize: 0,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    template: null,
    sort: null,
    outgoingLinks: [],
    properties: {},
  }
}

const tabs = [
  { entry: entry('/vault/a.md', 'Alpha'), content: '' },
  { entry: entry('/vault/b.md', 'Beta'), content: '' },
]

describe('NoteTabBar', () => {
  it('switches to another open note tab', () => {
    const onSelectTab = vi.fn()
    render(<NoteTabBar tabs={tabs} activeTabPath="/vault/a.md" onSelectTab={onSelectTab} onCloseTab={vi.fn()} />)

    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }))

    expect(onSelectTab).toHaveBeenCalledWith('/vault/b.md')
  })

  it('closes the active note tab', () => {
    const onCloseTab = vi.fn()
    render(<NoteTabBar tabs={tabs} activeTabPath="/vault/b.md" onSelectTab={vi.fn()} onCloseTab={onCloseTab} />)

    fireEvent.click(screen.getByRole('button', { name: 'Close active tab' }))

    expect(onCloseTab).toHaveBeenCalledWith('/vault/b.md')
  })

  it('closes a background tab on middle click without switching to it', () => {
    const onCloseTab = vi.fn()
    const onSelectTab = vi.fn()
    render(<NoteTabBar tabs={tabs} activeTabPath="/vault/b.md" onSelectTab={onSelectTab} onCloseTab={onCloseTab} />)

    const backgroundTab = screen.getByRole('tab', { name: 'Alpha' })
    fireEvent.mouseDown(backgroundTab, { button: 1 })
    fireEvent(backgroundTab, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }))

    expect(onCloseTab).toHaveBeenCalledWith('/vault/a.md')
    expect(onSelectTab).not.toHaveBeenCalled()
  })

  it('returns to the preserved search results', () => {
    const onReturnToSearch = vi.fn()
    render(
      <NoteTabBar
        tabs={tabs}
        activeTabPath="/vault/b.md"
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onReturnToSearch={onReturnToSearch}
        returnToSearchLabel="Back to search results"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Back to search results' }))

    expect(onReturnToSearch).toHaveBeenCalledOnce()
  })

  it('renders nothing without an active note', () => {
    const { container } = render(<NoteTabBar tabs={[]} activeTabPath={null} onSelectTab={vi.fn()} onCloseTab={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })
})
