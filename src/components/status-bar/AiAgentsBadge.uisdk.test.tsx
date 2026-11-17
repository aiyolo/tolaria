import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { AiAgentsBadge } from './AiAgentsBadge'
import type { AiAgentsStatus } from '../../lib/aiAgents'
import type { AiModelProvider } from '../../lib/aiTargets'

const agent = createAgent()

afterEach(cleanup)

const statuses: AiAgentsStatus = {
  claude_code: { status: 'installed', version: '1.0.20' },
  codex: { status: 'installed', version: '0.37.0' },
}

const openAiProvider: AiModelProvider = {
  id: 'openai',
  name: 'OpenAI',
  kind: 'open_ai',
  base_url: null,
  api_key_storage: 'local_file',
  api_key_env_var: 'OPENAI_API_KEY',
  headers: null,
  models: [{
    id: 'gpt-5.5',
    display_name: null,
    context_window: null,
    max_output_tokens: null,
    capabilities: {
      streaming: true, tools: false, vision: true, json_mode: true, reasoning: true,
    },
  }],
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

function findMenu(components: ReturnType<typeof namedOnPageComponents>, label: string) {
  const menu = components.find((component) => component.component === 'menu' && component.label === label)
  if (!menu) throw new Error(`menu "${label}" is missing from the snapshot`)
  return menu
}

function renderBadge(overrides: {
  onSetDefaultAgent?: (agentId: string) => void
  onSetDefaultTarget?: (target: string) => void
} = {}) {
  return render(
    <AiAgentsBadge
      statuses={statuses}
      defaultAgent="claude_code"
      locale="en"
      providers={[openAiProvider]}
      onSetDefaultAgent={overrides.onSetDefaultAgent ?? vi.fn()}
      onSetDefaultTarget={overrides.onSetDefaultTarget ?? vi.fn()}
    />,
  )
}

test('an agent can open the AI agents menu and switch the default agent through the real callbacks', async () => {
  const onSetDefaultAgent = vi.fn()
  const onSetDefaultTarget = vi.fn()
  renderBadge({ onSetDefaultAgent, onSetDefaultTarget })
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  expect(components.map((component) => component.label)).toContain('Open AI agent options')

  const menu = findMenu(components, 'Open AI agent options')
  expect(menu.actions, 'AI agents menu has no setOpen action').toContain('setOpen')
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = findMenu(namedOnPageComponents(), 'Open AI agent options')
  const codexChoice = openMenu.buttons.find((button) => button.includes('Codex'))
  if (!codexChoice) throw new Error(`Codex radio item is missing from the menu buttons: ${openMenu.buttons}`)
  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: [codexChoice] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(onSetDefaultAgent).toHaveBeenCalledExactlyOnceWith('codex')
  expect(onSetDefaultTarget).toHaveBeenCalledExactlyOnceWith('agent:codex')
})

test('an agent can select a configured model target through the real callback', async () => {
  const onSetDefaultTarget = vi.fn()
  renderBadge({ onSetDefaultTarget })
  await act(async () => { await Promise.resolve() })

  const menu = findMenu(namedOnPageComponents(), 'Open AI agent options')
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = findMenu(namedOnPageComponents(), 'Open AI agent options')
  const modelChoice = openMenu.buttons.find((button) => button.includes('gpt-5.5'))
  if (!modelChoice) throw new Error(`gpt-5.5 radio item is missing from the menu buttons: ${openMenu.buttons}`)
  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: [modelChoice] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(onSetDefaultTarget).toHaveBeenCalledExactlyOnceWith('model:openai/gpt-5.5')
})
