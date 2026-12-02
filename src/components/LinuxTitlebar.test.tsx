import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinuxTitlebar } from './LinuxTitlebar'
import { APP_COMMAND_EVENT_NAME } from '../hooks/appCommandDispatcher'
import { shouldUseCustomWindowChrome } from '../utils/platform'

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
vi.mock('../mock-tauri', () => ({ isTauri: () => true }))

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

  it('renders the pane divider aligned with the sidebar edge while the sidebar is visible', () => {
    document.body.style.setProperty('--pane-split-x', '294px')
    render(<LinuxTitlebar />)

    const divider = screen.getByTestId('titlebar-pane-divider')
    expect(divider).toBeVisible()
    expect(divider.className).toContain('titlebar-pane-divider')

    document.body.dataset.sidebarVisible = 'false'
    expect(divider).toBeInTheDocument()

    document.body.style.removeProperty('--pane-split-x')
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

  it('leaves sidebar view selection to the activity bar', () => {
    render(<LinuxTitlebar />)

    for (const name of ['Files', 'Tags', 'Search']) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
  })

  it('observes sidebar visibility and history availability', async () => {
    render(<LinuxTitlebar />)
    document.body.dataset.sidebarVisible = 'false'
    document.body.dataset.canGoBack = 'false'
    document.body.dataset.canGoForward = 'true'

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Go Back' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Go Forward' })).not.toBeDisabled()
    })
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
