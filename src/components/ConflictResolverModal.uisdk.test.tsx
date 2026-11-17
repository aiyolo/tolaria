import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import type { ConflictFileState } from '../hooks/useConflictResolver'
import { ConflictResolverModal } from './ConflictResolverModal'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

const FILE_STATES: ConflictFileState[] = [
  { file: 'notes/project.md', resolution: null, resolving: false },
  { file: 'notes/plan.md', resolution: null, resolving: false },
]

function renderModal(overrides: Partial<React.ComponentProps<typeof ConflictResolverModal>> = {}) {
  const props: React.ComponentProps<typeof ConflictResolverModal> = {
    open: true,
    fileStates: FILE_STATES,
    allResolved: false,
    committing: false,
    error: null,
    onResolveFile: vi.fn(),
    onOpenInEditor: vi.fn(),
    onCommit: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  }
  render(<ConflictResolverModal {...props} />)
  return props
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

function findDialog(components: ReturnType<typeof namedComponents>) {
  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog, 'conflict dialog is missing from the snapshot').toBeTruthy()
  return dialog!
}

test('an agent names the conflict dialog and every row action', () => {
  renderModal()

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of [
    'Resolve Merge Conflicts',
    'Keep mine: notes/project.md',
    'Keep theirs: notes/plan.md',
    'Open in editor: notes/project.md',
  ]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const dialog = findDialog(components)
  for (const action of ['Keep mine', 'Keep theirs', 'Open in editor', 'Cancel', 'Commit & continue']) {
    expect(dialog.buttons, `${action} is missing`).toContain(action)
  }
})

test('an agent resolves a focused file by pressing its row actions', async () => {
  const onResolveFile = vi.fn()
  renderModal({ onResolveFile })

  const components = namedComponents()
  const keepMine = components.find(
    (entry) => entry.component === 'button' && entry.label === 'Keep mine: notes/project.md',
  )
  const keepTheirs = components.find(
    (entry) => entry.component === 'button' && entry.label === 'Keep theirs: notes/plan.md',
  )
  expect(keepMine, 'row action for the first file is missing').toBeTruthy()
  expect(keepTheirs, 'row action for the second file is missing').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: keepMine!.ref, action: 'press' }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onResolveFile).toHaveBeenCalledWith('notes/project.md', 'ours')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: keepTheirs!.ref, action: 'press' }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onResolveFile).toHaveBeenCalledWith('notes/plan.md', 'theirs')
})

test('an agent commits when all files are resolved and cancels otherwise', async () => {
  const onCommit = vi.fn()
  const onClose = vi.fn()
  renderModal({ allResolved: true, onCommit, onClose })

  const dialog = findDialog(namedComponents())

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog.ref, action: 'press', args: ['Commit & continue'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onCommit).toHaveBeenCalledOnce()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog.ref, action: 'press', args: ['Cancel'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(onClose).toHaveBeenCalledOnce()
})
