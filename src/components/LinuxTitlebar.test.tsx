import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinuxTitlebar } from './LinuxTitlebar'
import { APP_COMMAND_EVENT_NAME } from '../hooks/appCommandDispatcher'
import { shouldUseCustomWindowChrome } from '../utils/platform'
import { SIDEBAR_VIEW_EVENT } from '../utils/sidebarViewEvents'

const {
  close,
  invoke,
  isMaximized,
  minimize,
  onResized,
  startDragging,
  startResizeDragging,
  toggleMaximize,
} = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue(undefined),
  startDragging: vi.fn().mockResolvedValue(undefined),
  startResizeDragging: vi.fn().mockResolvedValue(undefined),
  minimize: vi.fn().mockResolvedValue(undefined),
  toggleMaximize: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  isMaximized: vi.fn().mockResolvedValue(false),
  onResized: vi.fn().mockResolvedValue(() => {}),
}))

vi.mock('../utils/platform', () => ({
  isMac: () => false,
  shouldUseCustomWindowChrome: vi.fn(),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke,
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    startDragging,
    startResizeDragging,
    minimize,
    toggleMaximize,
    close,
    isMaximized,
    onResized,
  }),
}))

describe('LinuxTitlebar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(shouldUseCustomWindowChrome).mockReturnValue(true)
    document.body.dataset.sidebarVisible = 'true'
    document.body.dataset.canGoBack = 'true'
    document.body.dataset.canGoForward = 'false'
    document.body.dataset.sidebarView = 'files'
  })

  afterEach(() => {
    delete document.body.dataset.sidebarVisible
    delete document.body.dataset.canGoBack
    delete document.body.dataset.canGoForward
    delete document.body.dataset.sidebarView
  })

  it('does not render when custom desktop chrome is disabled', () => {
    vi.mocked(shouldUseCustomWindowChrome).mockReturnValue(false)

    render(<LinuxTitlebar />)

    expect(screen.queryByTestId('linux-titlebar')).toBeNull()
  })

  it('does not render the application menu in the custom titlebar', () => {
    render(<LinuxTitlebar />)

    expect(screen.queryByTestId('desktop-horizontal-menu')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Application menu' })).toBeNull()
  })

  it('dispatches a view-mode command from the titlebar sidebar control', () => {
    const listener = vi.fn()
    window.addEventListener(APP_COMMAND_EVENT_NAME, listener)

    render(<LinuxTitlebar />)
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))

    window.removeEventListener(APP_COMMAND_EVENT_NAME, listener)
    expect(listener).toHaveBeenCalledOnce()
    expect(listener.mock.calls[0][0].detail).toBe('view-editor-only')
  })

  it('dispatches sidebar view changes from the folder and search toggles', () => {
    const listener = vi.fn()
    window.addEventListener(SIDEBAR_VIEW_EVENT, listener)

    render(<LinuxTitlebar />)
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))

    window.removeEventListener(SIDEBAR_VIEW_EVENT, listener)
    expect(listener).toHaveBeenCalledOnce()
    expect(listener.mock.calls[0][0].detail).toBe('search')
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Files' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('selects tags and returns to files through the titlebar toggles', () => {
    const listener = vi.fn()
    window.addEventListener(SIDEBAR_VIEW_EVENT, listener)

    render(<LinuxTitlebar />)
    const tags = screen.getByRole('button', { name: 'Tags' })
    fireEvent.click(tags)
    expect(tags).toHaveAttribute('aria-pressed', 'true')
    expect(document.body.dataset.sidebarView).toBe('tags')
    expect(listener.mock.calls.at(-1)?.[0].detail).toBe('tags')

    fireEvent.click(screen.getByRole('button', { name: 'Files' }))
    expect(tags).toHaveAttribute('aria-pressed', 'false')
    expect(document.body.dataset.sidebarView).toBe('files')
    expect(listener.mock.calls.at(-1)?.[0].detail).toBe('files')
    window.removeEventListener(SIDEBAR_VIEW_EVENT, listener)
  })

  it('reads an initial tags view and observes later sidebar view changes', async () => {
    document.body.dataset.sidebarView = 'tags'
    render(<LinuxTitlebar />)
    const tags = screen.getByRole('button', { name: 'Tags' })
    expect(tags).toHaveAttribute('aria-pressed', 'true')

    document.body.dataset.sidebarView = 'search'
    await waitFor(() => expect(tags).toHaveAttribute('aria-pressed', 'false'))
    document.body.dataset.sidebarView = 'tags'
    await waitFor(() => expect(tags).toHaveAttribute('aria-pressed', 'true'))
  })

  it('names the tags toggle in Chinese', () => {
    render(<LinuxTitlebar locale="zh-CN" />)
    expect(screen.getByRole('button', { name: '标签' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('lets an agent select the tags sidebar view', async () => {
    const agent = createAgent()
    render(<LinuxTitlebar />)
    expect(agent.snapshot().some((entry) => entry.label === 'Tags')).toBe(true)

    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: 'Sidebar view', action: 'setValue', args: [['tags']] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(document.body.dataset.sidebarView).toBe('tags')
    expect(screen.getByRole('button', { name: 'Tags' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('dispatches history commands from the titlebar navigation buttons', () => {
    const listener = vi.fn()
    window.addEventListener(APP_COMMAND_EVENT_NAME, listener)

    render(<LinuxTitlebar />)
    fireEvent.click(screen.getByRole('button', { name: 'Go Back' }))

    window.removeEventListener(APP_COMMAND_EVENT_NAME, listener)
    expect(listener).toHaveBeenCalledOnce()
    expect(listener.mock.calls[0][0].detail).toBe('view-go-back')
    expect(screen.getByRole('button', { name: 'Go Forward' })).toBeDisabled()
  })

  it('routes titlebar double-click through the shared drag-region command only once', () => {
    render(<LinuxTitlebar />)

    fireEvent.mouseDown(screen.getByTestId('linux-titlebar'), { button: 0, detail: 2 })

    expect(invoke).toHaveBeenCalledWith('perform_current_window_titlebar_double_click')
    expect(toggleMaximize).not.toHaveBeenCalled()
    expect(startDragging).not.toHaveBeenCalled()
  })

  it('wires custom titlebar window controls to the current window', () => {
    render(<LinuxTitlebar />)

    fireEvent.click(screen.getByRole('button', { name: 'Minimize' }))
    fireEvent.click(screen.getByRole('button', { name: 'Maximize' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(minimize).toHaveBeenCalledOnce()
    expect(toggleMaximize).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })

  it('localizes titlebar window control labels', () => {
    render(<LinuxTitlebar locale="it-IT" />)

    expect(screen.getByRole('button', { name: 'Riduci a icona' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ingrandisci' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Chiudi' })).toBeTruthy()
  })
})
