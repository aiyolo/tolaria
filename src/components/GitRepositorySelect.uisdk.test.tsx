import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { GitRepositorySelect } from './GitRepositorySelect'

const agent = createAgent()

afterEach(cleanup)

test('an agent can name the repository select and change the repository', async () => {
  const onChange = vi.fn()
  render(
    <GitRepositorySelect
      label="Repository"
      onChange={onChange}
      repositories={[
        { path: '/vaults/one', label: 'Vault One' },
        { path: '/vaults/two', label: 'Vault Two' },
      ]}
      selectedPath="/vaults/one"
      testId="repository-select"
    />,
  )

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const select = components.find((entry) => entry.component === 'select' && entry.label === 'Repository')!
  expect(select.items?.map((item) => item.label)).toEqual(['Vault One', 'Vault Two'])
  expect(screen.getByTestId('repository-select')).toHaveTextContent('Vault One')

  const second = select.items?.find((item) => item.label === 'Vault Two')
  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [{ ref: 'Repository', action: 'setValue', args: [second!.value] }],
    })
  })
  expect(result!.ok, result!.error?.message).toBe(true)
  expect(onChange).toHaveBeenCalledExactlyOnceWith('/vaults/two')
})
