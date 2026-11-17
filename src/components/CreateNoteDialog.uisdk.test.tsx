import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { CreateNoteDialog } from './CreateNoteDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

function NoteDialogHarness({
  onCreate,
  onClose,
}: {
  onCreate: (title: string, type: string) => void
  onClose: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <CreateNoteDialog
      open={open}
      onClose={() => {
        setOpen(false)
        onClose()
      }}
      onCreate={onCreate}
    />
  )
}

test('an agent can name, fill and submit the create note dialog', async () => {
  const onCreate = vi.fn()
  const onClose = vi.fn()
  render(<NoteDialogHarness onCreate={onCreate} onClose={onClose} />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const labels = components.map((entry) => entry.label)
  for (const label of ['Title', 'Create New Note']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const input = components.find((entry) => entry.component === 'input' && entry.label === 'Title')
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(input, 'title input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Cancel')
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Create')
  expect(dialog?.buttons, 'type buttons are missing from the snapshot').toContain('Note')

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['My Note'] },
        { ref: dialog!.ref, action: 'press', args: ['Create'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onCreate).toHaveBeenCalledWith('My Note', 'Note')
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByText('Create New Note')).toBeNull()
})
