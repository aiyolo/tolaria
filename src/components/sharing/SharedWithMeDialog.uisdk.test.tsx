import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { IncomingShare } from '../../lib/sharing/sharesApi'
import { resetSharingForTests, type SharingState } from '../../lib/sharing/sharingStore'
import { SharedWithMeDialog } from './SharedWithMeDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const INCOMING: IncomingShare = {
  id: 's_9',
  vaultId: 'v_9',
  scope: 'ideas/tea.md',
  role: 'viewer',
  owner: { userId: 'u_lu', email: null, github: 'luca' },
}

function available(state: Partial<SharingState> = {}): SharingState {
  return { status: 'available', vaultId: 'v_1', outgoing: [], incoming: [], ...state }
}

beforeEach(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false
  }
  Element.prototype.releasePointerCapture ??= () => {}
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ shares: [] })))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  resetSharingForTests()
})

const agent = createAgent()

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can name the shared-with-me dialog, open a share and share its own vault', async () => {
  resetSharingForTests(available({ incoming: [INCOMING] }))
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign, pathname: '/' })
  const onShareVault = vi.fn()
  render(
    <SharedWithMeDialog open onOpenChange={vi.fn()} onShareVault={onShareVault} locale="en" />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of ['Shared with me', 'Open tea', 'Share my vault']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog?.buttons, 'share dialog buttons are missing from the snapshot').toContain('Open')

  await act(async () => {
    const opened = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Open'] }],
    })
    expect(opened.ok, opened.error?.message).toBe(true)
  })
  expect(assign).toHaveBeenCalledWith('/vaults/v_9/?note=ideas%2Ftea.md')

  await act(async () => {
    const shared = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Share my vault'] }],
    })
    expect(shared.ok, shared.error?.message).toBe(true)
  })
  expect(onShareVault).toHaveBeenCalledOnce()
})
