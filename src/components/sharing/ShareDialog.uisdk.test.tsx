import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { OutgoingShare } from '../../lib/sharing/sharesApi'
import { resetSharingForTests, type SharingState } from '../../lib/sharing/sharingStore'
import { ShareDialog } from './ShareDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

type RemoteWindow = { TOLARIA_REMOTE_URL?: string; TOLARIA_REMOTE_TOKEN?: string }

const NOTE = 'notes/plan.md'
const ANA: OutgoingShare = {
  id: 's_1',
  scope: NOTE,
  role: 'editor',
  grantee: { userId: 'u_ana', email: 'ana@example.com', github: 'ana' },
}

function available(state: Partial<SharingState> = {}): SharingState {
  return { status: 'available', vaultId: 'v_1', outgoing: [], incoming: [], ...state }
}

function shareApi(handlers: Partial<Record<string, (init: RequestInit) => Response>> = {}) {
  const routes = new Map(Object.entries(handlers))
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(input)}`
    const handler = routes.get(key)
    if (handler) return handler(init)
    if (key === 'GET /api/shares') return Response.json({ vaultId: 'v_1', shares: [] })
    if (key === 'GET /api/shares/incoming') return Response.json({ shares: [] })
    return Response.json({ error: { code: 'not_found' } }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

beforeEach(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false
  }
  Element.prototype.releasePointerCapture ??= () => {}
  Object.assign(window as RemoteWindow, { TOLARIA_REMOTE_URL: 'https://front.test', TOLARIA_REMOTE_TOKEN: 'via-front' })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (window as RemoteWindow).TOLARIA_REMOTE_URL
  delete (window as RemoteWindow).TOLARIA_REMOTE_TOKEN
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

test('an agent can name the share dialog, fill an invitee and invite them', async () => {
  const fetch = shareApi({
    'POST /api/shares': () => Response.json({ share: ANA }, { status: 201 }),
  })
  resetSharingForTests(available())
  render(<ShareDialog open onOpenChange={vi.fn()} vaultId="v_1" notePath={NOTE} locale="en" />)
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of ['Share', 'Email or GitHub username']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const input = components.find(
    (entry) => entry.component === 'input' && entry.label === 'Email or GitHub username',
  )
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(input, 'invitee input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'invite button is missing from the snapshot').toContain('Invite')

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['ana@example.com'] },
        { ref: dialog!.ref, action: 'press', args: ['Invite'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  await waitFor(() => {
    const post = fetch.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(post, 'no invite request was sent').toBeTruthy()
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      email: 'ana@example.com',
      role: 'editor',
      vaultId: 'v_1',
      path: NOTE,
    })
  })
  expect(await screen.findByTestId('share-success')).toHaveTextContent('ana@example.com')
})
