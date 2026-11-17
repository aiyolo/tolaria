import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { AddRemoteModal } from './AddRemoteModal'

vi.mock('../mock-tauri', () => ({
  isTauri: () => false,
  mockInvoke: vi.fn(),
}))

import { mockInvoke } from '../mock-tauri'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const mockInvokeFn = vi.mocked(mockInvoke)
const agent = createAgent()

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can name the add remote dialog, fill the URL and connect it', async () => {
  mockInvokeFn.mockResolvedValue({
    status: 'connected',
    message: 'Remote connected. This vault now tracks origin/main.',
  })
  const onClose = vi.fn()
  const onRemoteConnected = vi.fn()
  render(
    <AddRemoteModal
      open
      vaultPath="/vault"
      onClose={onClose}
      onRemoteConnected={onRemoteConnected}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of ['Add Remote', 'Repository URL']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const input = components.find(
    (entry) => entry.component === 'input' && entry.label === 'Repository URL',
  )
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(input, 'repository URL input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Connect Remote')

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['git@github.com:user/my-vault.git'] },
        { ref: dialog!.ref, action: 'press', args: ['Connect Remote'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  await waitFor(() => {
    expect(mockInvokeFn).toHaveBeenCalledWith('git_add_remote', {
      request: {
        vaultPath: '/vault',
        remoteUrl: 'git@github.com:user/my-vault.git',
      },
    })
  })
  expect(onRemoteConnected).toHaveBeenCalledWith('Remote connected. This vault now tracks origin/main.')
  expect(onClose).toHaveBeenCalledOnce()
})

test('an agent sees a backend error without the dialog closing', async () => {
  mockInvokeFn.mockResolvedValueOnce({
    status: 'incompatible_history',
    message: 'This repository has unrelated history.',
  })
  const onClose = vi.fn()
  const onRemoteConnected = vi.fn()
  render(
    <AddRemoteModal
      open
      vaultPath="/vault"
      onClose={onClose}
      onRemoteConnected={onRemoteConnected}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const input = namedComponents().find(
    (entry) => entry.component === 'input' && entry.label === 'Repository URL',
  )
  const dialog = namedComponents().find((entry) => entry.component === 'dialog')
  expect(input, 'repository URL input is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: input!.ref, action: 'setValue', args: ['https://example.com/repo.git'] },
        { ref: dialog!.ref, action: 'press', args: ['Connect Remote'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(await screen.findByTestId('add-remote-error')).toHaveTextContent(
    'This repository has unrelated history.',
  )
  expect(onRemoteConnected).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
})
