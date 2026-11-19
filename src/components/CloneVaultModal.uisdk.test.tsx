import { act, cleanup, render, waitFor } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { CloneVaultModal } from './CloneVaultModal'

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

test('an agent can name the clone dialog, fill the repository and clone it', async () => {
  mockInvokeFn.mockResolvedValue('Cloned successfully')
  const onClose = vi.fn()
  const onVaultCloned = vi.fn()
  render(<CloneVaultModal open onClose={onClose} onVaultCloned={onVaultCloned} defaultVaultPath={String.raw`C:\Users\me\Vaults\Getting Started`} />)
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of ['Clone Git Repo', 'Repository URL', 'Clone to']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const repoInput = components.find(
    (entry) => entry.component === 'input' && entry.label === 'Repository URL',
  )
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(repoInput, 'repository URL input is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'dialog buttons are missing from the snapshot').toContain('Clone & Open')

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: repoInput!.ref, action: 'setValue', args: ['git@github.com:user/my-vault.git'] },
        { ref: dialog!.ref, action: 'press', args: ['Clone & Open'] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  await waitFor(() => {
    expect(mockInvokeFn).toHaveBeenCalledWith('clone_git_repo', {
      url: 'git@github.com:user/my-vault.git',
      localPath: String.raw`C:\Users\me\Vaults\my-vault`,
    })
  })
  expect(onVaultCloned).toHaveBeenCalledWith(String.raw`C:\Users\me\Vaults\my-vault`, 'my-vault')
  expect(onClose).toHaveBeenCalledOnce()
})
