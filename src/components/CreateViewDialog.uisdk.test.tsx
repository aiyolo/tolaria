import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { ViewDefinition } from '../types'
import { CreateViewDialog } from './CreateViewDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

function ViewDialogHarness({
  onCreate,
  onClose,
  editingView,
}: {
  onCreate: (definition: ViewDefinition) => boolean | undefined | Promise<boolean | undefined>
  onClose: () => void
  editingView?: ViewDefinition | null
}) {
  const [open, setOpen] = useState(true)
  return (
    <CreateViewDialog
      open={open}
      onClose={() => {
        setOpen(false)
        onClose()
      }}
      onCreate={onCreate}
      availableFields={['type', 'status']}
      editingView={editingView}
    />
  )
}

test('an agent can name, fill and create a view', async () => {
  const onCreate = vi.fn(() => true)
  const onClose = vi.fn()
  render(<ViewDialogHarness onCreate={onCreate} onClose={onClose} />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const labels = components.map((entry) => entry.label)
  for (const label of ['Name', 'Create View']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const input = components.find((entry) => entry.component === 'input' && entry.label === 'Name')
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(input, 'name input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Cancel')
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Create')

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['Reading List'] },
        { ref: dialog!.ref, action: 'press', args: ['Create'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Reading List' }))
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByText('Create View')).toBeNull()
})

test('an agent can save an edited view', async () => {
  const onCreate = vi.fn(() => true)
  const onClose = vi.fn()
  const editingView: ViewDefinition = {
    name: 'Active Projects',
    icon: 'rocket',
    color: null,
    sort: null,
    filters: { all: [{ field: 'type', op: 'equals', value: 'Project' }] },
  }
  render(<ViewDialogHarness onCreate={onCreate} onClose={onClose} editingView={editingView} />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog?.label).toBe('Edit View')
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Save')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Save'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Active Projects' }))
  expect(onClose).toHaveBeenCalledOnce()
})
