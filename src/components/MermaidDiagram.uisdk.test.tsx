import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { APP_COMMAND_EVENT_NAME, APP_COMMAND_IDS } from '../hooks/appCommandDispatcher'
import { MermaidDiagram } from './MermaidDiagram'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const mermaidMock = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn(),
}))

vi.mock('mermaid', () => ({
  default: mermaidMock,
}))

const agent = createAgent()

afterEach(cleanup)

beforeEach(() => {
  vi.clearAllMocks()
  mermaidMock.render.mockResolvedValue({
    svg: '<svg aria-label="Rendered Mermaid"><g><text>A to B</text></g></svg>',
  })
})

const DIAGRAM = 'flowchart LR\nA --> B'
const SOURCE = '```mermaid\nflowchart LR\nA --> B\n```'

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

async function renderDiagram() {
  render(<MermaidDiagram diagram={DIAGRAM} source={SOURCE} />)
  await waitFor(() => {
    expect(screen.getByTestId('mermaid-diagram-viewport').querySelector('svg')).not.toBeNull()
  })
}

test('an agent can name the Mermaid controls and open the full-screen viewport by press', async () => {
  await renderDiagram()

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  for (const label of ['Open Mermaid diagram', 'Open the raw editor']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }

  const trigger = components.find(
    (entry) => entry.component === 'button' && entry.label === 'Open Mermaid diagram',
  )
  expect(trigger, 'full-screen trigger is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: trigger!.ref, action: 'press' }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(screen.getByTestId('mermaid-diagram-dialog-viewport')).toBeInTheDocument()
  const openedComponents = namedComponents()
  expect(openedComponents.map((entry) => entry.label), 'dialog title is missing after opening').toContain('Mermaid diagram')
  const openedDialog = openedComponents.find((entry) => entry.component === 'dialog')
  expect(openedDialog?.buttons, 'Close is missing from the opened dialog').toContain('Close')
})

test('an agent press on the raw editor button dispatches the real raw-editor command', async () => {
  const commands: string[] = []
  const handleCommand = (event: Event) => {
    if (event instanceof CustomEvent && typeof event.detail === 'string') {
      commands.push(event.detail)
    }
  }
  window.addEventListener(APP_COMMAND_EVENT_NAME, handleCommand)

  try {
    await renderDiagram()

    const button = namedComponents().find(
      (entry) => entry.component === 'button' && entry.label === 'Open the raw editor',
    )
    expect(button, 'raw editor button is missing from the snapshot').toBeTruthy()

    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: button!.ref, action: 'press' }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })

    expect(commands).toEqual([APP_COMMAND_IDS.editToggleRawEditor])
  } finally {
    window.removeEventListener(APP_COMMAND_EVENT_NAME, handleCommand)
  }
})
