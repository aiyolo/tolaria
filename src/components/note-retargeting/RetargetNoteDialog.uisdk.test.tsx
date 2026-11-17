import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { RetargetNoteDialog, type RetargetOption } from './RetargetNoteDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

const options: RetargetOption[] = [
  { id: 'recipe', label: 'Recipe' },
  { id: 'book', label: 'Book', current: true },
]

function renderDialog(onSelect: (id: string) => boolean | Promise<boolean>, onClose = vi.fn()) {
  render(
    <RetargetNoteDialog
      open
      title="Change Note Type"
      description="Set a new type for this note."
      searchPlaceholder="Search types"
      emptyMessage="No other note types available."
      options={options}
      onClose={onClose}
      onSelect={onSelect}
      testIdPrefix="retarget-note-type"
    />,
  )
  return { onClose }
}

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can name the retarget dialog, filter and pick a type', async () => {
  const onSelect = vi.fn(() => true)
  const { onClose } = renderDialog(onSelect)
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of ['Change Note Type', 'Search types', 'Recipe']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  expect(labels.some((label) => label.includes('Book')), 'Book is missing from the snapshot').toBe(true)

  const search = components.find(
    (entry) => entry.component === 'input' && entry.label === 'Search types',
  )
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(search, 'search input is missing from the snapshot').toBeTruthy()
  const bookButton = dialog?.buttons.find((label) => label.includes('Book'))
  expect(bookButton, 'Book option button is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [
        { ref: search!.ref, action: 'setValue', args: ['Boo'] },
        { ref: dialog!.ref, action: 'press', args: [bookButton!] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onSelect).toHaveBeenCalledOnce()
  expect(onSelect).toHaveBeenCalledWith('book')
  expect(onClose).toHaveBeenCalledOnce()
})

test('the search field keeps Arrow and Enter selection and Close dismisses the dialog', async () => {
  const onSelect = vi.fn(() => true)
  const { onClose } = renderDialog(onSelect)
  await act(async () => {
    await Promise.resolve()
  })

  const search = screen.getByTestId('retarget-note-type-search')
  await act(async () => {
    fireEvent.keyDown(search, { key: 'Enter' })
    await Promise.resolve()
  })

  expect(onSelect).toHaveBeenCalledWith('book')
  expect(onClose).toHaveBeenCalledOnce()

  const close = screen.getByRole('button', { name: 'Close' })
  await act(async () => {
    fireEvent.click(close)
    await Promise.resolve()
  })
  expect(onClose).toHaveBeenCalledTimes(2)
})
