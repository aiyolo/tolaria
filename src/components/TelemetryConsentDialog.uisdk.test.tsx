import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { TelemetryConsentDialog } from './TelemetryConsentDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const { dragRegionMouseDown } = vi.hoisted(() => ({
  dragRegionMouseDown: vi.fn(),
}))

vi.mock('../hooks/useDragRegion', () => ({
  useDragRegion: () => ({ onMouseDown: dragRegionMouseDown }),
}))

const agent = createAgent()

afterEach(cleanup)

function renderDialog(onAccept: () => Promise<boolean>, onDecline: () => Promise<boolean>) {
  render(<TelemetryConsentDialog onAccept={onAccept} onDecline={onDecline} />)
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

function findDialog(components: ReturnType<typeof namedComponents>) {
  const dialog = components.find((entry) => entry.component === 'alert-dialog')
  expect(dialog, 'telemetry alert dialog is missing from the snapshot').toBeTruthy()
  return dialog!
}

test('an agent names the telemetry alert dialog and its two answers', () => {
  renderDialog(vi.fn().mockResolvedValue(true), vi.fn().mockResolvedValue(true))

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Help improve Tolaria')

  const dialog = findDialog(components)
  expect(dialog.buttons).toEqual(expect.arrayContaining(['No thanks', 'Allow anonymous reporting']))
})

test('an agent can decline or allow anonymous reporting through the dialog buttons', async () => {
  const onAccept = vi.fn().mockResolvedValue(true)
  const onDecline = vi.fn().mockResolvedValue(true)
  renderDialog(onAccept, onDecline)

  const dialog = findDialog(namedComponents())

  await act(async () => {
    const declined = await agent.act({
      steps: [{ ref: dialog.ref, action: 'press', args: ['No thanks'] }],
    })
    expect(declined.ok, declined.error?.message).toBe(true)
  })
  expect(onDecline).toHaveBeenCalledOnce()
  expect(onAccept).not.toHaveBeenCalled()

  await act(async () => {
    const allowed = await agent.act({
      steps: [{ ref: dialog.ref, action: 'press', args: ['Allow anonymous reporting'] }],
    })
    expect(allowed.ok, allowed.error?.message).toBe(true)
  })
  expect(onAccept).toHaveBeenCalledOnce()
})

test('a failed choice keeps the dialog open with a recoverable error for the agent', async () => {
  const onAccept = vi.fn().mockResolvedValue(true)
  const onDecline = vi.fn().mockResolvedValue(false)
  renderDialog(onAccept, onDecline)

  const dialog = findDialog(namedComponents())

  await act(async () => {
    const declined = await agent.act({
      steps: [{ ref: dialog.ref, action: 'press', args: ['No thanks'] }],
    })
    expect(declined.ok, declined.error?.message).toBe(true)
  })

  expect(onDecline).toHaveBeenCalledOnce()
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t save this choice/i)
  expect(screen.getByTestId('telemetry-decline')).toBeEnabled()
  expect(screen.getByTestId('telemetry-accept')).toBeEnabled()
})
