import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { NoteListRenameDialog } from './NoteListContextMenuView'
import type { VaultEntry } from '../../types'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

const entry = {
  filename: '26q1-laputa-app.md',
  path: '/vault/26q1-laputa-app.md',
  relativePath: '26q1-laputa-app.md',
  title: '26q1 laputa app',
  type: 'note',
} as VaultEntry

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((component) => !component.offPage && component.component !== 'more')
  for (const component of components) {
    expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can name the rename dialog, fill a filename and submit it', async () => {
  const onRename = vi.fn()
  render(<NoteListRenameDialog entry={entry} locale="en" onClose={vi.fn()} onRename={onRename} />)
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((component) => component.label)
  for (const label of ['Rename filename', 'Filename']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const input = components.find(
    (component) => component.component === 'input' && component.label === 'Filename',
  )
  const dialog = components.find((component) => component.component === 'dialog')
  expect(input, 'filename input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'confirm and cancel are missing').toEqual(
    expect.arrayContaining(['Cancel', 'Rename']),
  )

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['renamed-note'] },
        { ref: dialog!.ref, action: 'press', args: ['Rename'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onRename).toHaveBeenCalledOnce()
  expect(onRename).toHaveBeenCalledWith('renamed-note')
})

test('the rename dialog opens with the current filename and Cancel closes it', async () => {
  const onClose = vi.fn()
  render(<NoteListRenameDialog entry={entry} locale="en" onClose={onClose} onRename={vi.fn()} />)
  await act(async () => {
    await Promise.resolve()
  })

  expect(screen.getByTestId('note-list-rename-input')).toHaveValue('26q1-laputa-app')

  const components = namedComponents()
  const dialog = components.find((component) => component.component === 'dialog')
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Cancel'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onClose).toHaveBeenCalledOnce()
})
