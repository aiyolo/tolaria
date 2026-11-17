import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { AddPropertyForm } from './AddPropertyForm'

const agent = createAgent()

afterEach(cleanup)

test('an agent can name the property type select and change the add-property mode', async () => {
  const onAdd = vi.fn()
  const onCancel = vi.fn()

  render(
    <AddPropertyForm
      onAdd={onAdd}
      onCancel={onCancel}
      vaultStatuses={['Active']}
      locale="en"
    />,
  )

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ['Property name', 'Value type', 'Property value', 'Add property', 'Cancel']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const select = components.find((entry) => entry.component === 'select' && entry.label === 'Value type')!
  const number = select.items?.find((item) => item.label === 'Number')
  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [
        { ref: 'Property name', action: 'setValue', args: ['estimate'] },
        { ref: 'Value type', action: 'setValue', args: [number!.value] },
        { ref: 'Property value', action: 'setValue', args: ['42'] },
        { ref: 'Add property', action: 'press' },
      ],
    })
  })
  expect(result!.ok, result!.error?.message).toBe(true)

  expect(screen.getByTestId('add-property-number-input')).toBeInTheDocument()
  expect(onAdd).toHaveBeenCalledExactlyOnceWith('estimate', '42', 'number')
})
