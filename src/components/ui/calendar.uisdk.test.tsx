import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { CalendarDropdown } from './calendar'

const agent = createAgent()

afterEach(cleanup)

test('an agent can name the calendar dropdown and change the month', async () => {
  const onChange = vi.fn()
  render(
    <CalendarDropdown
      options={[
        { value: 0, label: 'January' },
        { value: 1, label: 'February' },
      ]}
      value={0}
      onChange={onChange}
      aria-label="Month"
    />,
  )

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const select = components.find((entry) => entry.component === 'select' && entry.label === 'Month')!
  expect(select.items?.map((item) => item.label)).toEqual(['January', 'February'])
  expect(screen.getByRole('combobox', { name: 'Month' })).toHaveTextContent('January')

  const february = select.items?.find((item) => item.label === 'February')
  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [{ ref: 'Month', action: 'setValue', args: [february!.value] }],
    })
  })
  expect(result!.ok, result!.error?.message).toBe(true)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange.mock.calls[0][0].target.value).toBe('1')
})
