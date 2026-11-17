import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { CreateTypeDialog } from './CreateTypeDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

function TypeDialogHarness({
  onCreate,
  onClose,
}: {
  onCreate: (name: string) => boolean | undefined | Promise<boolean | undefined>
  onClose: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <CreateTypeDialog
      open={open}
      onClose={() => {
        setOpen(false)
        onClose()
      }}
      onCreate={onCreate}
    />
  )
}

test('an agent can name, fill and submit the create type dialog', async () => {
  const onCreate = vi.fn(() => true)
  const onClose = vi.fn()
  render(<TypeDialogHarness onCreate={onCreate} onClose={onClose} />)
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
  for (const label of ['Type Name', 'Create New Type']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const input = components.find((entry) => entry.component === 'input' && entry.label === 'Type Name')
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(input, 'name input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Cancel')
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Create')

  expect(document.activeElement, 'initialFocus should move focus to the name input').toBe(
    screen.getByPlaceholderText('e.g. Recipe, Book, Habit...')
  )

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['Recipe'] },
        { ref: dialog!.ref, action: 'press', args: ['Create'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onCreate).toHaveBeenCalledWith('Recipe')
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByText('Create New Type')).toBeNull()
})
