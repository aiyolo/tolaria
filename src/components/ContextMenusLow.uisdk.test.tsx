import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { createRef } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { useChangesContextMenu } from './note-list/NoteListChangesMenu'
import { FolderContextMenu } from './folder-tree/FolderContextMenu'
import type { ModifiedFile, VaultEntry } from '../types'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

const entry: VaultEntry = {
  path: '/vault/note.md',
  relativePath: 'note.md',
  title: 'Note',
  filename: 'note.md',
  type: 'note',
} as VaultEntry

const modifiedFiles: ModifiedFile[] = [
  { path: '/vault/note.md', relativePath: 'note.md', status: 'modified', addedLines: 1, deletedLines: 0 },
]

function ChangesMenuFixture({ onDiscardFile }: { onDiscardFile: (relativePath: string) => Promise<void> }) {
  const model = useChangesContextMenu({ isChangesView: true, onDiscardFile, modifiedFiles })
  return (
    <div>
      <button type="button" onClick={(event) => model.handleNoteContextMenu(entry, event)}>
        Open changes
      </button>
      {model.contextMenuNode}
      {model.dialogNode}
    </div>
  )
}

function namedOnPageComponents() {
  const components = agent
    .snapshot()
    .filter((component) => !component.offPage && component.component !== 'more')
  for (const component of components) {
    expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can open the changes menu, press Discard changes, and reach the confirm callback', async () => {
  const onDiscardFile = vi.fn().mockResolvedValue(undefined)
  render(<ChangesMenuFixture onDiscardFile={onDiscardFile} />)

  const components = namedOnPageComponents()
  expect(components.map((component) => component.label)).toContain('Discard changes')
  const menu = components.find((component) => component.component === 'menu')
  expect(menu?.actions, 'menu has no setOpen action').toContain('setOpen')
  if (!menu) throw new Error('changes menu is missing from the snapshot')

  await act(async () => {
    fireEvent.click(screen.getByText('Open changes'))
    await Promise.resolve()
  })

  await act(async () => {
    const closed = await agent.act({
      steps: [{ ref: menu.ref, action: 'setOpen', args: [false] }],
    })
    expect(closed.ok, closed.error?.message).toBe(true)

    const opened = await agent.act({
      steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }],
    })
    expect(opened.ok, opened.error?.message).toBe(true)

    const pressed = await agent.act({
      steps: [{ ref: menu.ref, action: 'press', args: ['Discard changes'] }],
    })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(screen.getByTestId('discard-confirm-dialog')).toBeVisible()
  await act(async () => {
    fireEvent.click(screen.getByTestId('discard-confirm-button'))
    await Promise.resolve()
  })
  expect(onDiscardFile).toHaveBeenCalledWith('note.md')
})

test('an agent can press a named folder action and run its real callback', async () => {
  const onDelete = vi.fn()
  render(
    <FolderContextMenu
      menu={{ path: 'projects', rootPath: '/vault', canRenameDelete: true, x: 40, y: 64 }}
      menuRef={createRef<HTMLDivElement>()}
      onRename={vi.fn()}
      onDelete={onDelete}
      onReveal={vi.fn()}
      onCopyPath={vi.fn()}
      onCreateFolder={vi.fn()}
      onCreateNote={vi.fn()}
    />,
  )
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  const menu = components.find((component) => component.component === 'menu')
  if (!menu) throw new Error('folder menu is missing from the snapshot')
  expect(menu.label, 'folder menu has no name').toBeTruthy()
  for (const label of ['Delete folder...', 'Rename folder...']) {
    expect(menu.buttons, `${label} is not a named menu action`).toContain(label)
  }

  await act(async () => {
    const closed = await agent.act({
      steps: [{ ref: menu.ref, action: 'setOpen', args: [false] }],
    })
    expect(closed.ok, closed.error?.message).toBe(true)

    const result = await agent.act({
      steps: [{ ref: menu.ref, action: 'press', args: ['Delete folder...'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onDelete).toHaveBeenCalledWith('projects', '/vault')
})

test('an open context menu consumes Escape before the Neighborhood layer sees it', async () => {
  render(
    <FolderContextMenu
      menu={{ path: 'projects', rootPath: '/vault', canRenameDelete: true, x: 40, y: 64 }}
      menuRef={createRef<HTMLDivElement>()}
      onDelete={vi.fn()}
    />,
  )
  await act(async () => { await Promise.resolve() })

  const content = screen.getByTestId('folder-context-menu')
  expect(content).toBeVisible()
  const notCancelled = fireEvent.keyDown(content, { key: 'Escape' })
  expect(notCancelled, 'Escape must be preventDefault-ed so Neighborhood history stays intact').toBe(false)
  expect(content).not.toBeVisible()
})
