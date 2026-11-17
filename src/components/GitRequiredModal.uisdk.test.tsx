import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { GitSetupDialog } from './GitRequiredModal'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

function renderDialog(onInitGit: () => Promise<void>, onDismiss: () => void, onNeverForVault?: () => void) {
  render(
    <GitSetupDialog
      open
      onInitGit={onInitGit}
      onDismiss={onDismiss}
      onNeverForVault={onNeverForVault}
    />,
  )
}

test('an agent finds the named Git setup dialog and its three unique actions', () => {
  renderDialog(vi.fn().mockResolvedValue(undefined), vi.fn(), vi.fn())

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Enable Git for this vault?')

  const dialog = components.find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'Git setup dialog is missing from the snapshot').toBeTruthy()
  for (const action of ['Never for this vault', 'Not now', 'Initialize Git']) {
    expect(dialog?.buttons, `${action} is missing`).toContain(action)
  }
})

test('an agent can press each of the three named options and run its callback', async () => {
  const onInitGit = vi.fn().mockResolvedValue(undefined)
  const onDismiss = vi.fn()
  const onNeverForVault = vi.fn()
  renderDialog(onInitGit, onDismiss, onNeverForVault)

  const dialog = namedComponents().find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'Git setup dialog is missing from the snapshot').toBeTruthy()

  for (const [action, callback] of [
    ['Never for this vault', onNeverForVault],
    ['Not now', onDismiss],
    ['Initialize Git', onInitGit],
  ] as const) {
    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: dialog!.ref, action: 'press', args: [action] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(callback, `${action} callback was not called`).toHaveBeenCalledOnce()
  }
})

test('an agent cannot dismiss the Git setup dialog while creation is pending', async () => {
  let resolve: () => void
  const onInitGit = vi.fn().mockReturnValue(new Promise<void>(r => { resolve = r }))
  const onDismiss = vi.fn()
  renderDialog(onInitGit, onDismiss)

  const dialog = namedComponents().find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'Git setup dialog is missing from the snapshot').toBeTruthy()
  expect(dialog?.actions, 'dialog has no setOpen action').toContain('setOpen')

  await act(async () => {
    fireEvent.click(screen.getByText('Initialize Git'))
    await Promise.resolve()
  })

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'setOpen', args: [false] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onDismiss).not.toHaveBeenCalled()

  await act(async () => {
    resolve!()
  })
})
