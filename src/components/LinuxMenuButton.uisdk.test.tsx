import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { LinuxMenuButton } from './LinuxMenuButton'

const { invoke, minimize, toggleMaximize, close } = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue(undefined),
  minimize: vi.fn().mockResolvedValue(undefined),
  toggleMaximize: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ minimize, toggleMaximize, close }),
}))

const agent = createAgent()

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function namedOnPageComponents() {
  const components = agent
    .snapshot()
    .filter((component) => !component.offPage && component.component !== 'more')
  for (const component of components) {
    expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can open a Linux menu and press an item through the real Tauri callback', async () => {
  render(<LinuxMenuButton />)
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  const labels = components.map((component) => component.label)
  expect(labels).toContain('Application menu')
  expect(labels).toContain('File')

  const menu = components.find((component) => component.component === 'menu' && component.label === 'File')
  if (!menu) throw new Error(`File menu is missing from the snapshot: ${JSON.stringify(components)}`)
  expect(menu.actions, 'File menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = namedOnPageComponents().find((component) => component.component === 'menu' && component.label === 'File')
  if (!openMenu) throw new Error('File menu disappeared after opening')
  expect(openMenu.buttons).toContain('New Note')

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['New Note'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(invoke).toHaveBeenCalledWith('trigger_menu_command', { id: 'file-new-note' })
})

test('an agent can open the application submenu and press a window action', async () => {
  render(<LinuxMenuButton />)
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  const appMenu = components.find((component) => component.component === 'menu' && component.label === 'Application menu')
  if (!appMenu) throw new Error('Application menu is missing from the snapshot')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: appMenu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openAppMenu = namedOnPageComponents().find((component) => component.component === 'menu' && component.label === 'Application menu')
  if (!openAppMenu) throw new Error('Application menu disappeared after opening')
  await act(async () => {
    const pressedSubmenu = await agent.act({ steps: [{ ref: openAppMenu.ref, action: 'press', args: ['Window'] }] })
    expect(pressedSubmenu.ok, pressedSubmenu.error?.message).toBe(true)
  })

  const windowSubmenu = namedOnPageComponents().find((component) => (
    component.component === 'menu' && component.label === 'Window' && component.open
  ))
  if (!windowSubmenu) throw new Error('Window submenu is missing from the snapshot after opening')
  expect(windowSubmenu.buttons, 'Window submenu has no Minimize action').toContain('Minimize')

  await act(async () => {
    const pressedAction = await agent.act({ steps: [{ ref: windowSubmenu.ref, action: 'press', args: ['Minimize'] }] })
    expect(pressedAction.ok, pressedAction.error?.message).toBe(true)
  })
  expect(minimize).toHaveBeenCalledOnce()
})
