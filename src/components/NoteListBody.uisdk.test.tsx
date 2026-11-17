import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { FilterPills } from './note-list/FilterPills'
import { InboxFilterPills } from './note-list/InboxFilterPills'
import { makeEntry, mockEntries, renderNoteList } from '../test-utils/noteListTestUtils'
import type { InboxPeriod, VaultEntry } from '../types'
import type { NoteListFilter } from '../utils/noteListHelpers'

const agent = createAgent()

afterEach(() => {
  cleanup()
})

function onPage() {
  return agent.snapshot().filter((entry) => !entry.offPage && entry.component !== 'more')
}

function expectEveryControlNamed(components: ReturnType<typeof onPage>) {
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
}

function findFilter(components: ReturnType<typeof onPage>, label: string) {
  const filter = components.find((entry) => entry.component === 'segmented-control' && entry.label === label)
  if (!filter) throw new Error(`${label} is missing from the snapshot`)
  return filter
}

async function selectValue(ref: string, value: string) {
  await act(async () => {
    const result = await agent.act({ steps: [{ ref, action: 'setValue', args: [value] }] })
    expect(result.ok, result.error?.message).toBe(true)
  })
}

function FilterHarness({ onChange }: { onChange?: (value: NoteListFilter) => void }) {
  const [active, setActive] = useState<NoteListFilter>('open')
  return (
    <FilterPills
      active={active}
      counts={{ open: 2, archived: 1 }}
      onChange={(value) => {
        onChange?.(value)
        setActive(value)
      }}
    />
  )
}

function InboxFilterHarness({ onChange }: { onChange?: (value: InboxPeriod) => void }) {
  const [active, setActive] = useState<InboxPeriod>('week')
  return (
    <InboxFilterPills
      active={active}
      counts={{ week: 3, month: 8, all: 12 }}
      onChange={(value) => {
        onChange?.(value)
        setActive(value)
      }}
    />
  )
}

const projectEntries: VaultEntry[] = [
  makeEntry({ path: '/p1.md', title: 'Open Project 1', isA: 'Project' }),
  makeEntry({ path: '/p3.md', title: 'Archived Project', isA: 'Project', archived: true }),
]

test('an agent can name the note filter and select a filter value', async () => {
  const onChange = vi.fn()
  render(<FilterHarness onChange={onChange} />)

  const components = onPage()
  expectEveryControlNamed(components)
  const filter = findFilter(components, 'Note filter')
  expect(filter.actions).toContain('setValue')
  expect(filter.value).toBe('open')
  expect(filter.items?.map((item) => item.value)).toEqual(['open', 'archived'])

  const archived = filter.items?.find((item) => item.value === 'archived')
  if (!archived) throw new Error('Archived is missing from the filter items')
  await selectValue(filter.ref, archived.value)

  expect(onChange).toHaveBeenCalledWith('archived')
  expect(screen.getByTestId('filter-pill-archived')).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByTestId('filter-pill-open')).toHaveAttribute('aria-checked', 'false')
})

test('an agent can name the inbox filter and select a period', async () => {
  const onChange = vi.fn()
  render(<InboxFilterHarness onChange={onChange} />)

  const components = onPage()
  expectEveryControlNamed(components)
  const filter = findFilter(components, 'Inbox filter')
  expect(filter.actions).toContain('setValue')
  expect(filter.value).toBe('week')
  expect(filter.items?.map((item) => item.value)).toEqual(['week', 'month', 'all'])

  const month = filter.items?.find((item) => item.value === 'month')
  if (!month) throw new Error('Month is missing from the filter items')
  await selectValue(filter.ref, month.value)

  expect(onChange).toHaveBeenCalledWith('month')
  expect(screen.getByTestId('inbox-pill-month')).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByTestId('inbox-pill-week')).toHaveAttribute('aria-checked', 'false')
})

test('the note-list body wires its filter to the real onNoteListFilterChange callback', async () => {
  const onNoteListFilterChange = vi.fn()
  renderNoteList({
    entries: projectEntries,
    selection: { kind: 'sectionGroup', type: 'Project' },
    noteListFilter: 'open',
    onNoteListFilterChange,
  })

  const components = onPage()
  expectEveryControlNamed(components)
  const filter = findFilter(components, 'Note filter')
  const archived = filter.items?.find((item) => item.value === 'archived')
  if (!archived) throw new Error('Archived is missing from the filter items')

  await selectValue(filter.ref, archived.value)

  expect(onNoteListFilterChange).toHaveBeenCalledWith('archived')
})

test('the virtualized note list keeps its listbox/option contract and note-open callback', () => {
  const { onReplaceActiveTab } = renderNoteList({ entries: mockEntries })

  const container = screen.getByTestId('note-list-container')
  expect(container).toHaveAttribute('role', 'listbox')
  expect(container).toHaveAttribute('aria-label', 'Notes')

  const options = screen.getAllByRole('option')
  expect(options.length).toBeGreaterThan(0)
  expect(options[0]).toHaveAttribute('data-note-path')

  expect(onPage().map((entry) => entry.component)).not.toContain('listbox')

  fireEvent.click(screen.getByText('Build Laputa App'))
  expect(onReplaceActiveTab).toHaveBeenCalledWith(mockEntries[0])
})
