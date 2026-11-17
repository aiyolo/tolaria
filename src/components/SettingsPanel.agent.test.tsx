import { act, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { beforeEach, expect, test, vi } from 'vitest'
import { SettingsPanel } from './SettingsPanel'
import type { Settings } from '../types'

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

const agent = createAgent()

beforeEach(() => {
  vi.clearAllMocks()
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
  window.localStorage.clear()
})

test('an agent can find every named control and set the theme to Dark', async () => {
  render(
    <SettingsPanel open={true} settings={emptySettings} onSave={onSave} onClose={vi.fn()} />,
  )
  await act(async () => {
    await Promise.resolve()
  })
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')

  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  expect(labels).toContain('Theme')

  const theme = components.find(
    (entry) => entry.component === 'segmented-control' && entry.label === 'Theme',
  )
  expect(theme, 'Theme segmented control is missing from the snapshot').toBeTruthy()
  const dark = theme!.items?.find((item) => item.label === 'Dark')
  expect(dark?.value, 'Dark item is missing from the snapshot').toBeTruthy()

  const result = await act(async () =>
    agent.act({
      steps: [{ ref: 'Theme', action: 'setValue', args: [dark!.value] }],
    }),
  )
  expect(result.ok, result.error?.message).toBe(true)

  expect(screen.getByTestId('settings-theme-dark')).toHaveAttribute('data-checked')
  expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ theme_mode: 'dark' }))
})
