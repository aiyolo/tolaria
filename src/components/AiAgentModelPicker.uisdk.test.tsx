import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { AiTargetModelPicker } from './AiAgentModelPicker'
import { buildAiWorkspaceTargetGroups } from './aiWorkspaceTargetGroups'
import { createAiAgentAvailability, createMissingAiAgentsStatus } from '../lib/aiAgents'
import type { AiModelProvider } from '../lib/aiTargets'

const agent = createAgent()

afterEach(cleanup)

const provider: AiModelProvider = {
  id: 'ollama-local',
  name: 'Ollama',
  kind: 'ollama',
  api_key_storage: 'none',
  models: [{
    id: 'llama3.2',
    display_name: 'Llama 3.2',
    capabilities: { streaming: true, tools: false, vision: false, json_mode: false, reasoning: false },
  }],
}

const groups = buildAiWorkspaceTargetGroups({
  ...createMissingAiAgentsStatus(),
  claude_code: createAiAgentAvailability('installed', '1.0.0'),
}, [provider])
const claudeTarget = groups.localAgents[0]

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

function renderPicker(overrides: {
  onSelectAgentModel?: (agentId: string, modelId: string) => void
  onSelectTarget?: (targetId: string) => void
} = {}) {
  return render(
    <AiTargetModelPicker
      catalog={{ claude_code: [{ id: 'sonnet', label: 'Sonnet' }] }}
      catalogReady
      disabled={false}
      groups={groups}
      locale="en"
      modelOptions={[{ id: '', label: 'Agent default' }, { id: 'sonnet', label: 'Sonnet' }]}
      onSelectAgentModel={overrides.onSelectAgentModel ?? vi.fn()}
      onSelectTarget={overrides.onSelectTarget ?? vi.fn()}
      selectedModelId=""
      selectedTarget={claudeTarget}
      side="bottom"
    />,
  )
}

test('an agent can open the target menu and select a model through the real callback', async () => {
  const onSelectAgentModel = vi.fn()
  const onSelectTarget = vi.fn()
  renderPicker({ onSelectAgentModel, onSelectTarget })
  await act(async () => { await Promise.resolve() })

  const label = 'AI target: Claude Code, Model: Agent default'
  const components = namedOnPageComponents()
  expect(components.map((component) => component.label)).toContain(label)

  const menu = findMenu(components, label)
  expect(menu.actions, 'target menu has no setOpen action').toContain('setOpen')
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = findMenu(namedOnPageComponents(), label)
  expect(openMenu.buttons).toContain('Sonnet')
  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['Sonnet'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(onSelectAgentModel).toHaveBeenCalledExactlyOnceWith('claude_code', 'sonnet')
  expect(onSelectTarget).not.toHaveBeenCalled()
})

test('an agent can choose a direct model target through the real callback', async () => {
  const onSelectTarget = vi.fn()
  renderPicker({ onSelectTarget })
  await act(async () => { await Promise.resolve() })

  const menu = findMenu(namedOnPageComponents(), 'AI target: Claude Code, Model: Agent default')
  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = findMenu(namedOnPageComponents(), 'AI target: Claude Code, Model: Agent default')
  const modelChoice = openMenu.buttons.find((button) => button.includes('Llama 3.2'))
  if (!modelChoice) throw new Error(`Llama 3.2 radio item is missing from the menu buttons: ${openMenu.buttons}`)
  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: [modelChoice] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(onSelectTarget).toHaveBeenCalledExactlyOnceWith('model:ollama-local/llama3.2')
})
