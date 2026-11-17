import { act, cleanup, render, screen, fireEvent } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { FormatSelector } from './FormatSelector'
import { IconEditableValue } from './IconEditableValue'
import { FilterFieldCombobox } from './FilterFieldCombobox'
import { NOTE_FORMAT_FRONTMATTER_KEY, NOTE_FORMAT_SHEET, NOTE_FORMAT_TEXT, type NoteFormat } from '../utils/noteFormat'

const agent = createAgent()

afterEach(() => {
  cleanup()
})

function LeafSelectorsHarness({
  onUpdateProperty,
  onSave,
  onFieldChange,
}: {
  onUpdateProperty: (key: string, value: string) => void
  onSave: (value: string) => void
  onFieldChange: (value: string) => void
}) {
  const [format, setFormat] = useState<NoteFormat>(NOTE_FORMAT_TEXT)
  const [field, setField] = useState('status')

  return (
    <>
      <FormatSelector
        format={format}
        locale="en"
        onUpdateProperty={(key, value) => {
          onUpdateProperty(key, value)
          if (value === NOTE_FORMAT_SHEET) setFormat(NOTE_FORMAT_SHEET)
        }}
        onDeleteProperty={() => {}}
      />
      <IconEditableValue
        value=""
        onSave={onSave}
        onCancel={vi.fn()}
        isEditing
        onStartEdit={vi.fn()}
      />
      <FilterFieldCombobox
        value={field}
        fields={['type', 'status', 'title']}
        onChange={(next) => {
          onFieldChange(next)
          setField(next)
        }}
      />
    </>
  )
}

test('an agent can find and drive every leaf selector', async () => {
  const onUpdateProperty = vi.fn()
  const onSave = vi.fn()
  const onFieldChange = vi.fn()

  render(
    <LeafSelectorsHarness
      onUpdateProperty={onUpdateProperty}
      onSave={onSave}
      onFieldChange={onFieldChange}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ['Display as', 'Emoji, icon name, or URL', 'Filter field']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  expect(components.map((entry) => entry.component)).toEqual(
    expect.arrayContaining(['button', 'select', 'autocomplete', 'combobox']),
  )

  const select = components.find((entry) => entry.component === 'select' && entry.label === 'Display as')!
  const autocomplete = components.find((entry) => entry.component === 'autocomplete')!
  const combobox = components.find((entry) => entry.component === 'combobox')!

  const formatChange = await agent.act({
    steps: [{ ref: select.ref, action: 'setValue', args: [NOTE_FORMAT_SHEET] }],
  })
  expect(formatChange.ok, formatChange.error?.message).toBe(true)
  expect(onUpdateProperty).toHaveBeenCalledWith(NOTE_FORMAT_FRONTMATTER_KEY, NOTE_FORMAT_SHEET)

  const textChange = await agent.act({
    steps: [{ ref: autocomplete.ref, action: 'setValue', args: ['rocket'] }],
  })
  expect(textChange.ok, textChange.error?.message).toBe(true)
  expect(screen.getByTestId('icon-editable-input')).toHaveValue('rocket')

  fireEvent.click(screen.getByTestId('icon-picker-option-rocket'))
  expect(onSave).toHaveBeenCalledExactlyOnceWith('rocket')

  const fieldChange = await agent.act({
    steps: [{ ref: combobox.ref, action: 'setValue', args: ['type'] }],
  })
  expect(fieldChange.ok, fieldChange.error?.message).toBe(true)
  expect(onFieldChange).toHaveBeenCalledExactlyOnceWith('type')
})
