import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { CommitDialog } from './CommitDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can name the commit dialog, draft a message and commit it', async () => {
  const onCommit = vi.fn()
  render(
    <CommitDialog
      open
      modifiedCount={3}
      onCommit={onCommit}
      onClose={vi.fn()}
    />,
  )

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Commit & Push')

  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog, 'commit dialog is missing from the snapshot').toBeTruthy()
  for (const action of ['Cancel', 'Commit & Push']) {
    expect(dialog?.buttons, `${action} is missing`).toContain(action)
  }

  const textarea = components.find(
    (entry) => entry.component === 'textarea' && entry.label === 'Commit message...',
  )
  expect(textarea, 'commit message field is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const drafted = await agent.act({
      steps: [{ ref: textarea!.ref, action: 'setValue', args: ['fix: agent drafted fix'] }],
    })
    expect(drafted.ok, drafted.error?.message).toBe(true)
  })
  await screen.findByDisplayValue('fix: agent drafted fix')

  await act(async () => {
    const submitted = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Commit & Push'] }],
    })
    expect(submitted.ok, submitted.error?.message).toBe(true)
  })

  expect(onCommit).toHaveBeenCalledExactlyOnceWith('fix: agent drafted fix')
})

test('an agent can generate a commit message from the diff and cancel afterwards', async () => {
  const onGenerateMessage = vi.fn().mockResolvedValue('Update generated draft')
  const onClose = vi.fn()
  render(
    <CommitDialog
      open
      modifiedCount={3}
      onGenerateMessage={onGenerateMessage}
      onCommit={vi.fn()}
      onClose={onClose}
    />,
  )

  const dialog = namedComponents().find((entry) => entry.component === 'dialog')
  expect(dialog, 'commit dialog is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Generate'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onGenerateMessage).toHaveBeenCalledOnce()

  await screen.findByDisplayValue('Update generated draft')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Cancel'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onClose).toHaveBeenCalledOnce()
})

test('the commit dialog keeps the submit shortcut reachable from the keyboard', () => {
  const onCommit = vi.fn()
  render(
    <CommitDialog
      open
      modifiedCount={3}
      suggestedMessage="Update alpha"
      onCommit={onCommit}
      onClose={vi.fn()}
    />,
  )

  const textarea = screen.getByPlaceholderText('Commit message...')
  fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true })
  expect(onCommit).toHaveBeenCalledWith('Update alpha')

  fireEvent.keyDown(textarea, { key: 'Escape' })
})
