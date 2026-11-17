import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsPanel } from './SettingsPanel'
import type { Settings } from '../types'
import { THEME_MODE_STORAGE_KEY } from '../lib/themeMode'

const emptySettings: Settings = {
  auto_pull_interval_minutes: null,
  git_enabled: null,
  git_path: null,
  git_provider: null,
  git_wsl_distro: null,
  autogit_enabled: null,
  autogit_use_ai_commit_messages: null,
  autogit_idle_threshold_seconds: null,
  autogit_inactive_threshold_seconds: null,
  auto_advance_inbox_after_organize: null,
  telemetry_consent: null,
  crash_reporting_enabled: null,
  analytics_enabled: null,
  anonymous_id: null,
  release_channel: null,
  automatic_update_checks_enabled: null,
  theme_mode: null,
  ui_language: null,
  date_display_format: null,
  default_ai_agent: null,
  hide_gitignored_files: null,
  all_notes_show_pdfs: null,
  all_notes_show_images: null,
  all_notes_show_unsupported: null,
}

const onSave = vi.fn()
const onClose = vi.fn()

function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    })),
  })
}

function renderOpenSettings(settings: Settings = emptySettings) {
  return render(
    <SettingsPanel open={true} settings={settings} onSave={onSave} onClose={onClose} />,
  )
}

function themeItems() {
  const root = screen.getByTestId('settings-theme-mode')
  return {
    root,
    light: screen.getByTestId('settings-theme-light'),
    dark: screen.getByTestId('settings-theme-dark'),
    hybrid: screen.getByTestId('settings-theme-hybrid'),
    system: screen.getByTestId('settings-theme-system'),
  }
}

describe('ThemeModeControl ui-sdk SegmentedControl', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installMatchMedia()
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.remove('dark')
  })

  it('renders four named radios with the documented roles and checked state', () => {
    renderOpenSettings()
    const { root, light, dark, hybrid, system } = themeItems()

    expect(root).toHaveAttribute('data-slot', 'segmented-control')
    expect(root).toHaveAttribute('role', 'radiogroup')
    expect(root).toHaveAttribute('aria-label', 'Theme')
    for (const [name, element] of [
      ['Light', light],
      ['Dark', dark],
      ['Hybrid', hybrid],
      ['System', system],
    ] as const) {
      expect(element).toHaveAttribute('data-slot', 'segmented-control-item')
      expect(screen.getByRole('radio', { name })).toBe(element)
    }
    expect(light).toHaveAttribute('aria-checked', 'true')
    expect(dark).toHaveAttribute('aria-checked', 'false')
    expect(hybrid).toHaveAttribute('aria-checked', 'false')
    expect(system).toHaveAttribute('aria-checked', 'false')
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })

  it('keeps one tab stop and checks adjacent items with ArrowRight and ArrowLeft', () => {
    renderOpenSettings()
    const { light, dark } = themeItems()

    const items = screen.getAllByRole('radio')
    expect(items.filter((item) => item.getAttribute('tabindex') === '0')).toHaveLength(1)
    expect(items.filter((item) => item.getAttribute('tabindex') === '-1')).toHaveLength(3)

    light.focus()
    expect(document.activeElement).toBe(light)
    fireEvent.keyDown(light, { key: 'ArrowRight' })
    expect(dark).toHaveAttribute('aria-checked', 'true')
    expect(dark).toHaveAttribute('data-checked')
    expect(document.activeElement).toBe(dark)
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ theme_mode: 'dark' }))

    fireEvent.keyDown(dark, { key: 'ArrowLeft' })
    expect(light).toHaveAttribute('aria-checked', 'true')
    expect(light).toHaveAttribute('data-checked')
    expect(document.activeElement).toBe(light)
  })

  it('keeps the focused checked item selected on Space', () => {
    renderOpenSettings()
    const { light, dark } = themeItems()

    light.focus()
    fireEvent.keyDown(light, { key: 'ArrowRight' })
    expect(dark).toHaveAttribute('aria-checked', 'true')
    const savesAfterArrow = onSave.mock.calls.length

    fireEvent.keyDown(dark, { key: ' ' })
    expect(dark).toHaveAttribute('aria-checked', 'true')
    expect(dark).toHaveAttribute('data-checked')
    expect(light).toHaveAttribute('aria-checked', 'false')
    expect(onSave).toHaveBeenCalledTimes(savesAfterArrow)
  })

  it('applies the selection immediately and saves it in the settings payload', () => {
    renderOpenSettings()
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(window.localStorage.getItem(THEME_MODE_STORAGE_KEY)).toBe('dark')

    fireEvent.click(screen.getByTestId('settings-save'))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ theme_mode: 'dark' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
