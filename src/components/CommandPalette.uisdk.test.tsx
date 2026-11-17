import { act, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import type { CommandAction } from '../hooks/useCommandRegistry'
import { CommandPalette } from './CommandPalette'

const agent = createAgent()

function makeCommand(overrides: Partial<CommandAction> = {}): CommandAction {
  return {
    id: 'test-cmd',
    label: 'Test Command',
    group: 'Navigation',
    keywords: [],
    enabled: true,
    execute: vi.fn(),
    ...overrides,
  }
}

function PaletteHarness({
  commands,
  onClose,
}: {
  commands: CommandAction[]
  onClose: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <CommandPalette
      open={open}
      commands={commands}
      onClose={() => {
        setOpen(false)
        onClose()
      }}
    />
  )
}

test('an agent can name, search and select a command that runs and closes the palette', async () => {
  const newNote = makeCommand({ id: 'new-note', label: 'New Note', group: 'Note' })
  const openSettings = makeCommand({ id: 'open-settings', label: 'Open Settings', group: 'Settings' })
  const onClose = vi.fn()
  render(<PaletteHarness commands={[newNote, openSettings]} onClose={onClose} />)
  await act(async () => {
    await Promise.resolve()
  })

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const command = components.find((entry) => entry.component === 'command')
  expect(command, 'command palette is missing from the snapshot').toBeTruthy()
  expect(components.map((entry) => entry.label)).toContain('Type a command...')
  expect(command!.items?.map((item) => item.label)).toContain('Open Settings')

  const selection = await act(async () =>
    agent.act({
      steps: [
        { ref: command!.ref, action: 'setValue', args: [openSettings.id] },
        { ref: command!.ref, action: 'setQuery', args: ['settings'] },
      ],
    }),
  )
  expect(selection.ok, selection.error?.message).toBe(true)
  const selected = agent.snapshot().find((entry) => entry.ref === command!.ref)
  expect(selected?.value).toBe(openSettings.id)
  expect(selected?.query).toBe('settings')

  await act(async () => {
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Type a command...' }), {
      key: 'Enter',
    })
  })

  expect(openSettings.execute).toHaveBeenCalledOnce()
  expect(newNote.execute).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByRole('combobox', { name: 'Type a command...' })).toBeNull()
})
