import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import type { FilterGroup } from '../types'
import { FilterBuilder } from './FilterBuilder'

const agent = createAgent()

afterEach(cleanup)

test('an agent can name the operator select and change the filter operator', async () => {
  const onChange = vi.fn()
  const group: FilterGroup = {
    all: [{ field: 'title', op: 'contains', value: '' }],
  }

  render(
    <FilterBuilder
      group={group}
      onChange={onChange}
      availableFields={['type', 'status', 'title']}
    />,
  )

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ['Filter field', 'Operator for title', 'Filter value', 'Add filter', 'Add group']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const operator = components.find((entry) => entry.component === 'select' && entry.label === 'Operator for title')!
  const empty = operator.items?.find((item) => item.label === 'is empty')
  expect(empty, 'is empty is missing from the operator items').toBeTruthy()

  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [{ ref: 'Operator for title', action: 'setValue', args: [empty!.value] }],
    })
  })
  expect(result!.ok, result!.error?.message).toBe(true)
  expect(onChange).toHaveBeenCalledWith({
    all: [{ field: 'title', op: 'is_empty', value: '' }],
  })
})
