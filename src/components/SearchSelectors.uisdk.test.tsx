import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { TypeSelector } from './TypeSelector'
import { WorkspaceSelector } from './WorkspaceSelector'
import { ListPropertiesPopover } from './note-list/ListPropertiesPopover'
import type { WorkspaceIdentity } from '../types'

const agent = createAgent()

afterEach(() => {
  cleanup()
})

const personalWorkspace: WorkspaceIdentity = {
  id: 'personal',
  label: 'Personal',
  alias: 'PE',
  path: '/personal',
  shortLabel: 'PE',
  color: 'green',
  icon: null,
  mounted: true,
  available: true,
  defaultForNewNotes: true,
}

const teamWorkspace: WorkspaceIdentity = {
  id: 'team',
  label: 'Team',
  alias: 'TE',
  path: '/team',
  shortLabel: 'TE',
  color: 'purple',
  icon: null,
  mounted: true,
  available: true,
  defaultForNewNotes: false,
}

function TypeHarness({ onUpdateProperty }: { onUpdateProperty: (key: string, value: unknown) => void }) {
  const [isA, setIsA] = useState<string | null>('Project')
  return (
    <TypeSelector
      isA={isA}
      availableTypes={['Project', 'Person', 'Topic']}
      typeColorKeys={{ Project: null, Person: null, Topic: null }}
      typeIconKeys={{ Project: null, Person: null, Topic: null }}
      onUpdateProperty={(key, value) => {
        onUpdateProperty(key, value)
        if (key === 'type') setIsA(value as string | null)
      }}
    />
  )
}

function WorkspaceHarness({ onChangeWorkspace }: { onChangeWorkspace: (workspace: WorkspaceIdentity) => void }) {
  const [currentWorkspace, setCurrentWorkspace] = useState(personalWorkspace)
  return (
    <WorkspaceSelector
      currentWorkspace={currentWorkspace}
      workspaces={[personalWorkspace, teamWorkspace]}
      onChangeWorkspace={(workspace) => {
        onChangeWorkspace(workspace)
        setCurrentWorkspace(workspace)
      }}
    />
  )
}

function ListPropertiesHarness({ onSave }: { onSave: (value: string[] | null) => void }) {
  const [currentDisplay, setCurrentDisplay] = useState<string[]>(['Priority'])
  return (
    <ListPropertiesPopover
      scope="all"
      availableProperties={['Priority', 'Owner']}
      currentDisplay={currentDisplay}
      triggerTitle="Customize columns"
      onSave={(value) => {
        onSave(value)
        setCurrentDisplay(value ?? [])
      }}
    />
  )
}

async function settle() {
  await act(async () => {
    await Promise.resolve()
  })
}

function onPage() {
  return agent.snapshot().filter((entry) => !entry.offPage && entry.component !== 'more')
}

function expectEveryControlNamed(components: ReturnType<typeof onPage>) {
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
}

test('an agent can name and change the type selector', async () => {
  const onUpdateProperty = vi.fn()
  render(<TypeHarness onUpdateProperty={onUpdateProperty} />)
  await settle()

  fireEvent.click(screen.getByTestId('type-selector').querySelector('button[data-slot="combobox-trigger"]')!)
  await settle()

  const components = onPage()
  expectEveryControlNamed(components)
  expect(components.map((entry) => entry.component)).toContain('combobox')
  const combobox = components.find((entry) => entry.component === 'combobox' && entry.label === 'Project')!
  expect(combobox.actions).toEqual(expect.arrayContaining(['setValue']))

  const result = await agent.act({
    steps: [{ ref: combobox.ref, action: 'setValue', args: ['Person'] }],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(onUpdateProperty).toHaveBeenCalledWith('type', 'Person')
  await settle()
  expect(screen.getByTestId('type-selector')).toHaveTextContent('Person')
})

test('an agent can name and change the workspace selector', async () => {
  const onChangeWorkspace = vi.fn()
  render(<WorkspaceHarness onChangeWorkspace={onChangeWorkspace} />)
  await settle()

  fireEvent.click(screen.getByRole('button', { name: 'Personal' }))
  await settle()

  const components = onPage()
  expectEveryControlNamed(components)
  const labels = components.map((entry) => entry.label)
  expect(labels).toContain('Personal')
  expect(components.map((entry) => entry.component)).toContain('combobox')
  const combobox = components.find((entry) => entry.component === 'combobox' && entry.label === 'Personal')!
  expect(combobox.actions).toEqual(expect.arrayContaining(['setValue']))

  const result = await agent.act({
    steps: [{ ref: combobox.ref, action: 'setValue', args: ['Team'] }],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(onChangeWorkspace).toHaveBeenCalledExactlyOnceWith(teamWorkspace)
  await settle()
  expect(screen.getByTestId('workspace-selector')).toHaveTextContent('Team')
})

test('an agent can name and drive the note-list property picker', async () => {
  const onSave = vi.fn()
  render(<ListPropertiesHarness onSave={onSave} />)
  await settle()

  fireEvent.click(screen.getByTestId('list-properties-btn'))
  await settle()

  const components = onPage()
  expectEveryControlNamed(components)
  const labels = components.map((entry) => entry.label)
  for (const label of ['Show in note list', 'Search note-list properties', 'Priority', 'Owner']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  expect(components.map((entry) => entry.component)).toEqual(
    expect.arrayContaining(['popover', 'input', 'checkbox', 'listbox']),
  )

  const ownerCheckbox = components.find((entry) => entry.component === 'checkbox' && entry.label === 'Owner')!
  expect(ownerCheckbox.actions).toEqual(expect.arrayContaining(['setChecked']))
  const checked = await agent.act({
    steps: [{ ref: ownerCheckbox.ref, action: 'setChecked', args: [true] }],
  })
  expect(checked.ok, checked.error?.message).toBe(true)
  expect(onSave).toHaveBeenCalledWith(['Priority', 'Owner'])

  const listbox = components.find((entry) => entry.component === 'listbox' && entry.label === 'Show in note list')!
  expect(listbox.actions).toEqual(expect.arrayContaining(['setValue']))
  const selected = await agent.act({
    steps: [{ ref: listbox.ref, action: 'setValue', args: [['Owner']] }],
  })
  expect(selected.ok, selected.error?.message).toBe(true)
  expect(onSave).toHaveBeenCalledWith(['Owner'])
  expect(components.some((entry) => entry.label === 'Reorder Owner' && entry.component === 'button')).toBe(true)
})

test('keeps checkbox activation and the dnd-kit drag handle separate', async () => {
  const onSave = vi.fn()
  render(<ListPropertiesHarness onSave={onSave} />)
  await settle()
  fireEvent.click(screen.getByTestId('list-properties-btn'))
  await settle()

  const owner = screen.getByRole('checkbox', { name: 'Owner' })
  const handle = screen.getByRole('button', { name: 'Reorder Owner' })
  expect(handle).toHaveAttribute('aria-roledescription', 'sortable')
  expect(owner).not.toHaveAttribute('aria-roledescription')

  fireEvent.click(owner)
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave).toHaveBeenCalledWith(['Priority', 'Owner'])

  fireEvent.click(handle)
  expect(onSave).toHaveBeenCalledTimes(1)
})
