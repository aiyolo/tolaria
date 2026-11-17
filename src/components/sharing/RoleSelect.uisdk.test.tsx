import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { RoleSelect } from './RoleSelect'

const agent = createAgent()

afterEach(cleanup)

test('an agent can name the role select and change the role', async () => {
  const onChange = vi.fn()
  render(
    <RoleSelect
      value="editor"
      onChange={onChange}
      label="Role"
      testId="share-role"
      locale="en"
    />,
  )

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const select = components.find((entry) => entry.component === 'select' && entry.label === 'Role')!
  expect(select.items?.map((item) => item.label)).toEqual(['Can edit', 'Can view'])
  expect(screen.getByTestId('share-role')).toHaveTextContent('Can edit')

  const viewer = select.items?.find((item) => item.label === 'Can view')
  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [{ ref: 'Role', action: 'setValue', args: [viewer!.value] }],
    })
  })
  expect(result!.ok, result!.error?.message).toBe(true)
  expect(onChange).toHaveBeenCalledExactlyOnceWith('viewer')
})
