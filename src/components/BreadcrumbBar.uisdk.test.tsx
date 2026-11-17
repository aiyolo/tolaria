import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { BreadcrumbBar } from './BreadcrumbBar'
import type { VaultEntry } from '../types'

vi.mock('../hooks/useDragRegion', () => ({
  useDragRegion: () => ({ onMouseDown: vi.fn() }),
}))

const agent = createAgent()

afterEach(cleanup)

const entry: VaultEntry = {
  path: '/vault/note/test.md',
  filename: 'test.md',
  title: 'Test Note',
  isA: 'Note',
  aliases: [],
  belongsTo: [],
  relatedTo: [],
  status: null,
  archived: false,
  modifiedAt: 1700000000,
  createdAt: null,
  fileSize: 100,
  snippet: '',
  wordCount: 0,
  relationships: {},
  icon: null,
  color: null,
  order: null,
  outgoingLinks: [],
  template: null,
  sort: null,
  sidebarLabel: null,
  view: null,
  visible: null,
  properties: {},
  organized: false,
  favorite: false,
  favoriteIndex: null,
  listPropertiesDisplay: [],
  hasH1: false,
}

const baseProps = {
  wordCount: 100,
  showDiffToggle: false,
  diffMode: false,
  diffLoading: false,
  onToggleDiff: vi.fn(),
}

function namedOnPageComponents() {
  const components = agent
    .snapshot()
    .filter((component) => !component.offPage && component.component !== 'more')
  for (const component of components) {
    expect(
      component.label,
      `${component.component} ${component.ref} has no name`,
    ).toBeTruthy()
  }
  return components
}

function findMenu(components: ReturnType<typeof namedOnPageComponents>, label: string) {
  const menu = components.find((component) => component.component === 'menu' && component.label === label)
  if (!menu) throw new Error(`menu "${label}" is missing from the snapshot`)
  return menu
}

test('an agent can name the breadcrumb actions, open the menu and run a core note action', async () => {
  const onCopyDeepLink = vi.fn()
  render(
    <BreadcrumbBar
      entry={entry}
      {...baseProps}
      onArchive={vi.fn()}
      onCopyDeepLink={onCopyDeepLink}
      onDelete={vi.fn()}
      onToggleFavorite={vi.fn()}
    />,
  )
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  const labels = components.map((component) => component.label)
  expect(labels).toContain('More note actions')
  expect(labels).toContain('Add to favorites')

  const menu = findMenu(components, 'More note actions')
  expect(menu.actions, 'overflow menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = findMenu(namedOnPageComponents(), 'More note actions')
  expect(openMenu.buttons).toContain('Copy note deeplink')
  expect(openMenu.buttons).toContain('Archive this note')

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['Copy note deeplink'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(onCopyDeepLink).toHaveBeenCalledExactlyOnceWith(entry)
})

test('the overflow trigger carries its accessible name and the menu closes back to it', async () => {
  render(<BreadcrumbBar entry={entry} {...baseProps} onDelete={vi.fn()} />)
  await act(async () => { await Promise.resolve() })

  const trigger = screen.getByRole('button', { name: 'More note actions' })
  expect(trigger).toHaveAttribute('data-testid', 'breadcrumb-overflow-menu-trigger')

  await act(async () => {
    trigger.focus()
  })
  const menu = findMenu(namedOnPageComponents(), 'More note actions')
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })
  const openMenu = findMenu(namedOnPageComponents(), 'More note actions')
  await act(async () => {
    const closed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'setOpen', args: [false] }] })
    expect(closed.ok, closed.error?.message).toBe(true)
  })
  expect(trigger).toHaveFocus()
})
