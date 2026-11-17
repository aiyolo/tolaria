import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import type { ChangeActionTarget } from './NoteListChangesMenu'
import { ChangeConfirmDialog } from './NoteListChangesMenuView'
import type { VaultEntry } from '../../types'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

let approve = false
const agent = createAgent({ allow: (step) => !step.confirm || approve })

afterEach(() => {
  approve = false
  cleanup()
})

const entry = {
  filename: 'note.md',
  path: '/vault/note.md',
  relativePath: 'note.md',
  title: 'Note',
  type: 'note',
} as VaultEntry

function target(action: ChangeActionTarget['action']): ChangeActionTarget {
  return { entry, action, relativePath: 'note.md' }
}

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((component) => !component.offPage && component.component !== 'more')
  for (const component of components) {
    expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent needs confirmation before discarding changes and then runs the callback', async () => {
  const onConfirm = vi.fn()
  render(
    <ChangeConfirmDialog
      actionTarget={target('discard')}
      locale="en"
      onCancel={vi.fn()}
      onConfirm={onConfirm}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((component) => component.label)
  expect(labels, 'discard title is missing').toContain('Discard changes')
  const dialog = components.find((component) => component.component === 'dialog')
  expect(dialog?.buttons, 'confirm and cancel are missing').toEqual(
    expect.arrayContaining(['Cancel', 'Discard']),
  )

  const discard = { steps: [{ ref: dialog!.ref, action: 'press', args: ['Discard'] }] }
  await act(async () => {
    const refused = await agent.act(discard)
    expect(refused.ok).toBe(false)
  })
  expect(onConfirm).not.toHaveBeenCalled()

  approve = true
  await act(async () => {
    const allowed = await agent.act(discard)
    expect(allowed.ok, allowed.error?.message).toBe(true)
  })
  expect(onConfirm).toHaveBeenCalledOnce()
})

test('an agent can name the restore dialog and confirm it without a person check', async () => {
  const onConfirm = vi.fn()
  render(
    <ChangeConfirmDialog
      actionTarget={target('restore')}
      locale="en"
      onCancel={vi.fn()}
      onConfirm={onConfirm}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((component) => component.label)
  expect(labels, 'restore title is missing').toContain('Restore note')
  const dialog = components.find((component) => component.component === 'dialog')
  expect(dialog?.buttons, 'restore button is missing').toContain('Restore')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Restore'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onConfirm).toHaveBeenCalledOnce()
})
