import { act, cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { TOLARIA_PRODUCT_BOARD_URL } from '../constants/feedback'
import { FeedbackDialog } from './FeedbackDialog'
import { TooltipProvider } from './ui/tooltip'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const { trackEvent } = vi.hoisted(() => ({ trackEvent: vi.fn() }))

vi.mock('../lib/telemetry', () => ({ trackEvent }))
vi.mock('../utils/url', () => ({
  openExternalUrl: vi.fn().mockResolvedValue(undefined),
}))

const { openExternalUrl } = (await import('../utils/url')) as typeof import('../utils/url') & {
  openExternalUrl: ReturnType<typeof vi.fn>
}

const agent = createAgent()

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderDialog() {
  render(
    <FeedbackDialog open onClose={vi.fn()} buildNumber="b281" releaseChannel={null} />,
    { wrapper: TooltipProvider },
  )
}

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent finds the named feedback dialog and its contribution actions', () => {
  renderDialog()

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Contribute to Tolaria')

  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog, 'feedback dialog is missing from the snapshot').toBeTruthy()
  for (const action of ['Check out Refactoring', 'Open Product Board', 'Copy Diagnostics', 'Close']) {
    expect(dialog?.buttons, `${action} is missing`).toContain(action)
  }
})

test('an agent can open a contribution link and the analytics event matches it', async () => {
  renderDialog()

  const dialog = namedComponents().find((entry) => entry.component === 'dialog')
  expect(dialog, 'feedback dialog is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Open Product Board'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(openExternalUrl).toHaveBeenCalledWith(TOLARIA_PRODUCT_BOARD_URL)
  expect(trackEvent).toHaveBeenCalledWith('contribution_action_clicked', {
    action: 'feature_requests',
    surface: 'contribute_dialog',
    url: TOLARIA_PRODUCT_BOARD_URL,
  })
})

test('an agent can close the feedback dialog through its Close action', async () => {
  const onClose = vi.fn()
  render(
    <FeedbackDialog open onClose={onClose} buildNumber="b281" releaseChannel={null} />,
    { wrapper: TooltipProvider },
  )

  const dialog = namedComponents().find((entry) => entry.component === 'dialog')
  expect(dialog, 'feedback dialog is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Close'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onClose).toHaveBeenCalledOnce()
})
