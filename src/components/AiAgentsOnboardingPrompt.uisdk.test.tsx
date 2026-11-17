import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import type { AiAgentsStatus } from '../lib/aiAgents'
import { AiAgentsOnboardingPrompt } from './AiAgentsOnboardingPrompt'

const { openExternalUrl } = vi.hoisted(() => ({ openExternalUrl: vi.fn() }))

vi.mock('../utils/url', () => ({ openExternalUrl }))
vi.mock('../hooks/useDragRegion', () => ({
  useDragRegion: () => ({ onMouseDown: vi.fn() }),
}))

const agent = createAgent()

const missingStatuses: AiAgentsStatus = {
  claude_code: { status: 'missing', version: null },
  codex: { status: 'missing', version: null },
  copilot: { status: 'missing', version: null },
  opencode: { status: 'missing', version: null },
  pi: { status: 'missing', version: null },
  antigravity: { status: 'missing', version: null },
  kiro: { status: 'missing', version: null },
  hermes: { status: 'missing', version: null },
}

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

test('an agent can open the supported agents menu and press an install link through the real callback', async () => {
  render(
    <AiAgentsOnboardingPrompt
      statuses={missingStatuses}
      onContinue={vi.fn()}
    />,
  )
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  expect(components.map((component) => component.label)).toContain('Supported agents')
  const menu = components.find((component) => component.component === 'menu' && component.label === 'Supported agents')
  if (!menu) throw new Error(`Supported agents menu is missing from the snapshot: ${JSON.stringify(components)}`)
  expect(menu.actions, 'supported agents menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = namedOnPageComponents().find((component) => component.component === 'menu' && component.label === 'Supported agents')
  if (!openMenu) throw new Error('Supported agents menu disappeared after opening')
  expect(openMenu.buttons).toContain('Claude Code')

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['Claude Code'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(openExternalUrl).toHaveBeenCalledExactlyOnceWith('https://docs.anthropic.com/en/docs/claude-code')
})
