import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createAgent } from '@ui-sdk/react/agent'
import { Toast } from './Toast'
import { ColorSwatch } from './ColorInput'

function ToastHarness({ onDismiss }: { onDismiss?: () => void }) {
  const [message, setMessage] = useState<string | null>(null)
  return (
    <>
      <button type="button" onClick={() => setMessage('Saved successfully')}>
        Show toast
      </button>
      <Toast
        message={message}
        onDismiss={() => {
          onDismiss?.()
          setMessage(null)
        }}
      />
    </>
  )
}

describe('Toast', () => {
  it('shows a named, non-focus-stealing toast and dismisses it after its duration', async () => {
    vi.useFakeTimers()
    const onDismiss = vi.fn()
    render(<ToastHarness onDismiss={onDismiss} />)

    const trigger = screen.getByRole('button', { name: 'Show toast' })
    trigger.focus()
    fireEvent.click(trigger)

    const region = screen.getByRole('region')
    expect(within(region).getByText('Saved successfully')).toBeTruthy()
    expect(document.querySelector('[data-ui-sdk-announcer][aria-live="polite"]')).toBeTruthy()
    expect(document.querySelector('[data-ui-sdk-announcer][aria-live="assertive"]')).toBeTruthy()
    expect(document.activeElement).toBe(trigger)
    expect(onDismiss).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(2000)
    })

    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-slot="toast"]')).toBeNull()
  })

  it('closes through its close control and reports onDismiss once', async () => {
    const onDismiss = vi.fn()
    render(<ToastHarness onDismiss={onDismiss} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show toast' }))

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(onDismiss).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.querySelector('[data-slot="toast"]')).toBeNull())
  })
})

describe('ColorSwatch ui-sdk color picker', () => {
  it('commits a controlled color change from the color input', async () => {
    function ControlledSwatch() {
      const [color, setColor] = useState('#ff0000')
      return <ColorSwatch color={color} onChange={setColor} />
    }

    render(<ControlledSwatch />)
    fireEvent.click(screen.getByTestId('color-swatch'))

    const hex = await screen.findByRole('textbox', { name: 'Color' })
    fireEvent.change(hex, { target: { value: '#00ff00' } })
    fireEvent.keyDown(hex, { key: 'Enter' })

    await waitFor(() => {
      expect((screen.getByTestId('color-swatch') as HTMLElement).style.background).toBe(
        'rgb(0, 255, 0)',
      )
    })
  })

  it('exposes named controls in the agent snapshot', () => {
    const agent = createAgent()
    render(<ColorSwatch color="#ff0000" />)

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== 'more')
    expect(components.length).toBeGreaterThan(0)
    expect(components.every((entry) => Boolean(entry.label))).toBe(true)

    const labels = components.map((entry) => entry.label)
    expect(labels).toContain('Selected color: #ff0000')
    expect(components.filter((entry) => entry.label === 'Selected color: #ff0000').length).toBeGreaterThanOrEqual(2)
  })
})
