import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { CollectionLayoutHeaderControls } from './CollectionLayoutControls'

const agent = createAgent()

afterEach(cleanup)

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

function renderControls(overrides: { onLayoutChange?: (layout: string) => void; onGroupByChange?: (property: string) => void } = {}) {
  return render(
    <CollectionLayoutHeaderControls
      layout="kanban"
      groupBy="status"
      groups={['status', 'priority']}
      locale="en"
      onLayoutChange={overrides.onLayoutChange ?? vi.fn()}
      onGroupByChange={overrides.onGroupByChange ?? vi.fn()}
    />,
  )
}

test('an agent can name the layout menus and change the layout through the real callback', async () => {
  const onLayoutChange = vi.fn()
  renderControls({ onLayoutChange })
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  const labels = components.map((component) => component.label)
  expect(labels).toContain('Layout: Kanban')
  expect(labels).toContain('Group by status')

  const menu = findMenu(components, 'Layout: Kanban')
  expect(menu.actions, 'layout menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })
  const openMenu = findMenu(namedOnPageComponents(), 'Layout: Kanban')
  expect(openMenu.buttons).toContain('List')

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['List'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(onLayoutChange).toHaveBeenCalledExactlyOnceWith('list')
})

test('an agent can change the group-by property through the real callback', async () => {
  const onGroupByChange = vi.fn()
  renderControls({ onGroupByChange })
  await act(async () => { await Promise.resolve() })

  const menu = findMenu(namedOnPageComponents(), 'Group by status')
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })
  const openMenu = findMenu(namedOnPageComponents(), 'Group by status')
  expect(openMenu.buttons).toContain('priority')

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['priority'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(onGroupByChange).toHaveBeenCalledExactlyOnceWith('priority')
})
