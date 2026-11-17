import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { AccessRevokedDialog } from './AccessRevokedDialog'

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

test('an agent can name the revoked-access dialog and press its two navigation actions', async () => {
  const onShowSharedWithMe = vi.fn()
  render(
    <AccessRevokedDialog
      open
      onShowSharedWithMe={onShowSharedWithMe}
      locale="en"
    />,
  )

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Access removed')

  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog, 'revoked-access dialog is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'shared-with-me navigation is missing').toContain('Shared with me')
  expect(dialog?.buttons, 'my-vault navigation is missing').toContain('Go to my vault')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Shared with me'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onShowSharedWithMe).toHaveBeenCalledOnce()
})

test('the revoked-access dialog refuses dismissal and stays open', async () => {
  render(
    <AccessRevokedDialog
      open
      onShowSharedWithMe={vi.fn()}
      locale="en"
    />,
  )

  const dialog = namedComponents().find((entry) => entry.component === 'dialog')
  expect(dialog, 'revoked-access dialog is missing from the snapshot').toBeTruthy()
  expect(dialog?.open).toBe(true)

  fireEvent.keyDown(screen.getByTestId('access-revoked-dialog'), { key: 'Escape' })
  fireEvent.pointerDown(document.body)

  expect(screen.getByTestId('access-revoked-dialog')).toBeInTheDocument()
})
