import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { Label } from '@ui-sdk/react/label'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { LabeledSelect, SettingsSwitchControl } from './SettingsControls'
import { Button } from './ui/button'
import { Checkbox } from './ui/checkbox'

const agent = createAgent()

afterEach(cleanup)

const dateFormatOptions = [
  { value: 'us', label: 'US format' },
  { value: 'iso', label: 'ISO format' },
]

interface FixtureCallbacks {
  onSelectChange: (value: string) => void
  onSwitchChange: (checked: boolean) => void
  onCheckboxChange: (checked: boolean) => void
  onButtonClick: () => void
}

function SettingsControlsFixture({
  onSelectChange,
  onSwitchChange,
  onCheckboxChange,
  onButtonClick,
}: FixtureCallbacks) {
  const [dateFormat, setDateFormat] = useState('us')
  const [autoSync, setAutoSync] = useState(false)
  const [analytics, setAnalytics] = useState(false)

  return (
    <>
      <LabeledSelect
        label="Date format"
        value={dateFormat}
        onValueChange={(value) => {
          setDateFormat(value)
          onSelectChange(value)
        }}
        options={dateFormatOptions}
        testId="settings-date-format"
      />
      <SettingsSwitchControl
        id="settings-auto-sync"
        label="Auto sync"
        checked={autoSync}
        onChange={(checked) => {
          setAutoSync(checked)
          onSwitchChange(checked)
        }}
      />
      <Label htmlFor="settings-analytics">Usage analytics</Label>
      <Checkbox
        id="settings-analytics"
        checked={analytics}
        onCheckedChange={(checked) => {
          const next = checked === true
          setAnalytics(next)
          onCheckboxChange(next)
        }}
      />
      <Button type="button" onClick={onButtonClick}>
        Test connection
      </Button>
    </>
  )
}

test('an agent can name and drive the shared settings controls', async () => {
  const callbacks: FixtureCallbacks = {
    onSelectChange: vi.fn(),
    onSwitchChange: vi.fn(),
    onCheckboxChange: vi.fn(),
    onButtonClick: vi.fn(),
  }
  render(<SettingsControlsFixture {...callbacks} />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }

  const labels = components.map((entry) => entry.label)
  for (const label of ['Date format', 'Auto sync', 'Usage analytics', 'Test connection']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  expect(components.map((entry) => entry.component)).toEqual(
    expect.arrayContaining(['select', 'switch', 'checkbox', 'button'])
  )

  const dateFormat = components.find((entry) => entry.label === 'Date format')
  const isoOption = dateFormat?.items?.find((item) => item.label === 'ISO format')
  expect(isoOption?.value, 'ISO format item is missing from the snapshot').toBeTruthy()

  let result: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [
        { ref: 'Date format', action: 'setValue', args: [isoOption!.value] },
        { ref: 'Auto sync', action: 'setChecked', args: [true] },
        { ref: 'Usage analytics', action: 'setChecked', args: [true] },
        { ref: 'Test connection', action: 'press' },
      ],
    })
  })

  expect(result!.ok, result!.error?.message).toBe(true)
  expect(callbacks.onSelectChange).toHaveBeenCalledWith('iso')
  expect(callbacks.onSwitchChange).toHaveBeenCalledWith(true)
  expect(callbacks.onCheckboxChange).toHaveBeenCalledWith(true)
  expect(callbacks.onButtonClick).toHaveBeenCalledTimes(1)

  expect(screen.getByTestId('settings-date-format')).toHaveAttribute('data-value', 'iso')
  expect(screen.getByRole('switch', { name: 'Auto sync' })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('checkbox', { name: 'Usage analytics' })).toHaveAttribute('aria-checked', 'true')
})
