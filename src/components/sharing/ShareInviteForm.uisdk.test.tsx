import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import type { ShareInvite } from './useShareInvite'
import { ShareInviteForm } from './ShareInviteForm'

const agent = createAgent()

afterEach(cleanup)

function shareInvite(overrides: Partial<ShareInvite> = {}): ShareInvite {
  return {
    invitee: '',
    editInvitee: vi.fn(),
    role: 'editor',
    setRole: vi.fn(),
    scope: 'note',
    setScope: vi.fn(),
    pending: false,
    feedback: null,
    invite: vi.fn(),
    ...overrides,
  }
}

test('an agent can name the share selects and change the scope and role', async () => {
  const form = shareInvite()
  render(<ShareInviteForm form={form} canShareNote locale="en" />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ['What to share', 'Email or GitHub username', 'Role', 'Invite']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const scope = components.find((entry) => entry.component === 'select' && entry.label === 'What to share')!
  const role = components.find((entry) => entry.component === 'select' && entry.label === 'Role')!
  expect(scope.items?.map((item) => item.label)).toEqual(['This note', 'Whole vault'])
  expect(role.items?.map((item) => item.label)).toEqual(['Can edit', 'Can view'])
  expect(screen.getByTestId('share-scope')).toHaveTextContent('This note')
  expect(screen.getByTestId('share-role')).toHaveTextContent('Can edit')

  const vault = scope.items?.find((item) => item.label === 'Whole vault')
  const viewer = role.items?.find((item) => item.label === 'Can view')
  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [
        { ref: 'What to share', action: 'setValue', args: [vault!.value] },
        { ref: 'Role', action: 'setValue', args: [viewer!.value] },
      ],
    })
  })
  expect(result!.ok, result!.error?.message).toBe(true)
  expect(form.setScope).toHaveBeenCalledExactlyOnceWith('vault')
  expect(form.setRole).toHaveBeenCalledExactlyOnceWith('viewer')
})
