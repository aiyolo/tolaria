import { act, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import type { VaultEntry } from '../types'
import { QuickOpenPalette } from './QuickOpenPalette'

const agent = createAgent()

function makeEntry(path: string, title: string, modifiedAt: number): VaultEntry {
  return {
    path,
    filename: path.split('/').at(-1)!,
    title,
    isA: 'Note',
    aliases: [],
    belongsTo: [],
    relatedTo: [],
    status: 'Active',
    owner: null,
    cadence: null,
    archived: false,
    modifiedAt,
    createdAt: modifiedAt,
    fileSize: 100,
    snippet: '',
    wordCount: 0,
    relationships: {},
    icon: null,
    color: null,
    order: null,
    template: null,
    sort: null,
    outgoingLinks: [],
  }
}

const alpha = makeEntry('/vault/note/alpha.md', 'Alpha Project', 3)
const beta = makeEntry('/vault/note/beta.md', 'Beta Notes', 2)

function QuickOpenHarness({
  onSelect,
  onClose,
}: {
  onSelect: (entry: VaultEntry) => void
  onClose: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <QuickOpenPalette
      open={open}
      entries={[alpha, beta]}
      onSelect={onSelect}
      onClose={() => {
        setOpen(false)
        onClose()
      }}
    />
  )
}

test('an agent can name, query and select a quick-open result', async () => {
  const onSelect = vi.fn()
  const onClose = vi.fn()
  render(<QuickOpenHarness onSelect={onSelect} onClose={onClose} />)
  await act(async () => {
    await Promise.resolve()
  })

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  expect(labels).toContain('Search notes...')
  expect(labels).toContain('Quick open results')

  const query = await act(async () =>
    agent.act({
      steps: [{ ref: 'Search notes...', action: 'setValue', args: ['a'] }],
    }),
  )
  expect(query.ok, query.error?.message).toBe(true)
  expect(screen.getByRole('textbox', { name: 'Search notes...' })).toHaveValue('a')

  const selection = await act(async () =>
    agent.act({
      steps: [{ ref: 'Quick open results', action: 'setValue', args: [beta.path] }],
    }),
  )
  expect(selection.ok, selection.error?.message).toBe(true)
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(beta)
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByRole('textbox', { name: 'Search notes...' })).toBeNull()
})
