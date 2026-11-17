import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { createRef } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { SheetContextMenu } from './SheetContextMenu'
import { SortDropdown } from './SortDropdown'
import { NoteListContextMenuNode } from './note-list/NoteListContextMenuView'
import type { SheetContextMenuState } from '../utils/sheetContextMenuState'
import type { VaultEntry } from '../types'

let approveConfirm = false
const agent = createAgent({ allow: (step) => !step.confirm || approveConfirm })

afterEach(() => {
  approveConfirm = false
  cleanup()
})

function namedOnPageComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const component of components) {
    expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
  }
  return components
}

const sheetState: SheetContextMenuState = {
  columnName: 'B',
  frozenColumns: 0,
  frozenRows: 0,
  isWrapped: false,
  left: 40,
  row: 3,
  top: 64,
}

function SheetMenuFixture({ onNumberFormat, onClose }: { onNumberFormat: (format: string) => void; onClose?: () => void }) {
  const noop = vi.fn()
  return (
    <div data-testid="sheet-host" tabIndex={0}>
      <SheetContextMenu
        locale="en"
        state={sheetState}
        onBold={noop}
        onClearFormatting={noop}
        onClose={onClose ?? noop}
        onDeleteColumn={noop}
        onDeleteRow={noop}
        onDecreaseDecimals={noop}
        onFreezeColumns={noop}
        onFreezeRows={noop}
        onIncreaseDecimals={noop}
        onInsertColumnLeft={noop}
        onInsertColumnRight={noop}
        onInsertRowAbove={noop}
        onInsertRowBelow={noop}
        onItalic={noop}
        onNumberFormat={onNumberFormat}
        onToggleWrapText={noop}
        onUnfreezeColumns={noop}
        onUnfreezeRows={noop}
      />
    </div>
  )
}

test('an agent can open the sheet menu and press a named number format', async () => {
  const onNumberFormat = vi.fn()
  render(<SheetMenuFixture onNumberFormat={onNumberFormat} />)
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  expect(components.map((entry) => entry.label)).toContain('B3')
  const menu = components.find((entry) => entry.component === 'menu')
  if (!menu) throw new Error('sheet menu is missing from the snapshot')
  expect(menu.actions, 'sheet menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const closed = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [false] }] })
    expect(closed.ok, closed.error?.message).toBe(true)
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
    const pressed = await agent.act({ steps: [{ ref: menu.ref, action: 'press', args: ['Percentage'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(onNumberFormat).toHaveBeenCalledExactlyOnceWith('0.00%')
})

test('the sheet menu consumes Escape and returns focus to the workbook surface', async () => {
  const onClose = vi.fn()
  render(<SheetMenuFixture onClose={onClose} onNumberFormat={vi.fn()} />)
  await act(async () => { await Promise.resolve() })
  const host = screen.getByTestId('sheet-host')
  host.focus()
  const content = screen.getByTestId('sheet-context-menu')
  expect(content).toBeVisible()

  await act(async () => {
    expect(fireEvent.keyDown(content, { key: 'Escape' })).toBe(false)
    await Promise.resolve()
  })

  expect(onClose).toHaveBeenCalled()
  expect(screen.queryByTestId('sheet-context-menu')).not.toBeInTheDocument()
  expect(host).toHaveFocus()
})

const noteEntry = {
  filename: 'note.md',
  path: '/vault/note.md',
  relativePath: 'note.md',
  title: 'Note',
  type: 'note',
} as VaultEntry

test('an agent needs confirmation before pressing the destructive note action', async () => {
  const onDeletePaths = vi.fn()
  render(
    <NoteListContextMenuNode
      ctxMenu={{ entry: noteEntry, x: 40, y: 64 }}
      ctxMenuRef={createRef<HTMLDivElement>()}
      locale="en"
      returnFocusRef={createRef<HTMLElement>()}
      onDeletePaths={onDeletePaths}
      onClose={vi.fn()}
    />,
  )
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  expect(components.map((entry) => entry.label)).toContain('Note')
  const menu = components.find((entry) => entry.component === 'menu')
  if (!menu) throw new Error('note menu is missing from the snapshot')
  expect(menu.actions, 'note menu has no setOpen action').toContain('setOpen')
  const deleteLabel = menu.buttons.find((label) => label.includes('Delete this note'))
  expect(deleteLabel, 'destructive note action has no name').toBeTruthy()
  if (!deleteLabel) throw new Error('destructive note action is missing')

  const remove = { steps: [{ ref: menu.ref, action: 'press', args: [deleteLabel] }] }
  await act(async () => {
    const refused = await agent.act(remove)
    expect(refused.ok).toBe(false)
  })
  expect(onDeletePaths).not.toHaveBeenCalled()

  approveConfirm = true
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
    const pressed = await agent.act(remove)
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(onDeletePaths).toHaveBeenCalledExactlyOnceWith([noteEntry.path])
})

test('an agent can open the sort menu and press a named sort option', async () => {
  const onChange = vi.fn()
  render(<SortDropdown current="modified" direction="desc" groupLabel="__list__" locale="en" onChange={onChange} />)
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  const menu = components.find((entry) => entry.component === 'menu')
  if (!menu) throw new Error('sort menu is missing from the snapshot')
  expect(menu.actions, 'sort menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })
  expect(namedOnPageComponents().map((entry) => entry.label)).toContain('Sort by Modified')

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: menu.ref, action: 'press', args: ['Title'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(onChange).toHaveBeenCalledExactlyOnceWith('__list__', 'title', 'asc')
})

test('the sort menu keeps End and Enter selection and returns focus to the trigger', async () => {
  render(<SortDropdown current="modified" direction="desc" groupLabel="__list__" locale="en" onChange={vi.fn()} />)
  const trigger = screen.getByTestId('sort-button-__list__')

  await act(async () => {
    fireEvent.click(trigger)
    await Promise.resolve()
  })
  const menu = screen.getByTestId('sort-menu-__list__')
  await act(async () => {
    fireEvent.keyDown(menu, { key: 'End' })
    await Promise.resolve()
  })
  const lastOption = screen.getByTestId('sort-option-status')
  expect(lastOption).toHaveFocus()

  await act(async () => {
    fireEvent.keyDown(lastOption, { key: 'Enter' })
    await Promise.resolve()
  })
  expect(screen.queryByTestId('sort-menu-__list__')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
})
