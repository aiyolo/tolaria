import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

let approve = false
const agent = createAgent({ allow: (step) => !step.confirm || approve })

afterEach(cleanup)

function renderDialog(onConfirm: () => void, onCancel: () => void) {
  render(
    <ConfirmDeleteDialog
      open
      title="Delete permanently?"
      message="This cannot be undone."
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  )
}

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent finds the named destructive dialog and its confirm and cancel actions', () => {
  renderDialog(vi.fn(), vi.fn())

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Delete permanently?')

  const dialog = components.find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'destructive dialog is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'confirm action is missing').toContain('Permanently delete selected notes')
  expect(dialog?.buttons, 'cancel action is missing').toContain('Cancel')
})

test('an agent cannot confirm the destructive action until a person allows it', async () => {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  renderDialog(onConfirm, onCancel)

  const dialog = namedComponents().find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'destructive dialog is missing from the snapshot').toBeTruthy()

  const step = {
    steps: [{ ref: dialog!.ref, action: 'press', args: ['Permanently delete selected notes'] }],
  }

  approve = false
  await act(async () => {
    const refused = await agent.act(step)
    expect(refused.ok, refused.error?.message).toBe(false)
  })
  expect(onConfirm).not.toHaveBeenCalled()

  approve = true
  await act(async () => {
    const allowed = await agent.act(step)
    expect(allowed.ok, allowed.error?.message).toBe(true)
  })
  expect(onConfirm).toHaveBeenCalledOnce()
})

test('an agent pressing Cancel closes through onCancel', async () => {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  renderDialog(onConfirm, onCancel)

  const dialog = namedComponents().find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'destructive dialog is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Cancel'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onCancel).toHaveBeenCalledOnce()
  expect(onConfirm).not.toHaveBeenCalled()
})

test('the confirm button marks the destructive action for a person', () => {
  renderDialog(vi.fn(), vi.fn())
  const button = screen.getByTestId('confirm-delete-btn')
  expect(button).toHaveAttribute('data-agent-confirm')
  fireEvent.click(button)
})
