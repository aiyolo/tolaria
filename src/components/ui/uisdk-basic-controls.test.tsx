import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Checkbox } from './checkbox'
import { Separator } from './separator'
import { Switch } from './switch'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

globalThis.__UI_SDK_STRICT__ = true
Element.prototype.getAnimations = () => []
Element.prototype.checkVisibility = () => true
Element.prototype.getClientRects = () => [] as unknown as DOMRectList

const agent = createAgent()

afterEach(cleanup)

function pressSpace(element: Element) {
  // jsdom does not synthesize the activation click a browser sends when Space
  // is pressed on a focused button, so fire the key events and that click.
  fireEvent.keyDown(element, { key: ' ', code: 'Space' })
  fireEvent.keyUp(element, { key: ' ', code: 'Space' })
  fireEvent.click(element)
}

function ControlledSwitch() {
  const [checked, setChecked] = useState(false)
  return (
    <Switch
      aria-label="Notifications"
      checked={checked}
      onCheckedChange={setChecked}
    />
  )
}

function ControlledCheckbox() {
  const [checked, setChecked] = useState(false)
  return (
    <Checkbox
      aria-label="Accept terms"
      checked={checked}
      onCheckedChange={setChecked}
    />
  )
}

function NamedControls() {
  const [checked, setChecked] = useState(false)
  return (
    <>
      <Separator />
      <Switch aria-label="Agent switch" checked={checked} onCheckedChange={setChecked} />
      <Checkbox aria-label="Agent checkbox" checked={false} onCheckedChange={() => {}} />
    </>
  )
}

describe('Separator', () => {
  it('renders with the slot, orientation and visual classes', () => {
    render(<Separator decorative={false} data-testid="divider" />)

    const separator = screen.getByTestId('divider')
    expect(separator).toHaveAttribute('data-slot', 'separator')
    expect(separator).toHaveAttribute('role', 'separator')
    expect(separator).toHaveAttribute('aria-orientation', 'horizontal')
    expect(separator).toHaveAttribute('data-orientation', 'horizontal')
    expect(separator).toHaveClass('bg-border', 'data-[orientation=horizontal]:h-px')
  })

  it('supports vertical and decorative separators', () => {
    render(<Separator orientation="vertical" decorative data-testid="divider" />)

    const separator = screen.getByTestId('divider')
    expect(separator).toHaveAttribute('data-orientation', 'vertical')
    expect(separator).toHaveAttribute('role', 'none')
    expect(separator).not.toHaveAttribute('aria-orientation')
    expect(separator).toHaveClass('data-[orientation=vertical]:w-px')
  })
})

describe('Switch', () => {
  it('renders the named control with slot, state and merged classes', () => {
    render(
      <Switch
        aria-label="Airplane mode"
        checked
        onCheckedChange={() => {}}
        className="custom-switch"
      />
    )

    const control = screen.getByRole('switch', { name: 'Airplane mode' })
    expect(control).toHaveAttribute('data-slot', 'switch')
    expect(control).toHaveAttribute('data-state', 'checked')
    expect(control).toHaveAttribute('aria-checked', 'true')
    expect(control).toHaveClass('custom-switch', 'bg-primary')
    expect(control.querySelector('[data-slot="switch-thumb"]')).toHaveClass('translate-x-4')
  })

  it('updates a controlled switch through its change callback', () => {
    render(<ControlledSwitch />)

    const control = screen.getByRole('switch', { name: 'Notifications' })
    expect(control).toHaveAttribute('aria-checked', 'false')
    expect(control).toHaveClass('bg-input')

    fireEvent.click(control)

    expect(control).toHaveAttribute('aria-checked', 'true')
    expect(control).toHaveAttribute('data-state', 'checked')
    expect(control).toHaveClass('bg-primary')
    expect(control.querySelector('[data-slot="switch-thumb"]')).toHaveClass('translate-x-4')
  })

  it('toggles a focused switch with Space', () => {
    render(<ControlledSwitch />)

    const control = screen.getByRole('switch', { name: 'Notifications' })
    control.focus()
    pressSpace(control)

    expect(control).toHaveAttribute('aria-checked', 'true')
  })

  it('starts unchecked from defaultChecked when uncontrolled', () => {
    render(<Switch aria-label="Dark mode" defaultChecked onCheckedChange={() => {}} />)

    const control = screen.getByRole('switch', { name: 'Dark mode' })
    expect(control).toHaveAttribute('aria-checked', 'true')
    pressSpace(control)
    expect(control).toHaveAttribute('aria-checked', 'false')
  })
})

describe('Checkbox', () => {
  it('renders the named control with slot, state, indicator and merged classes', () => {
    render(
      <Checkbox
        aria-label="Enable backups"
        checked
        onCheckedChange={() => {}}
        className="custom-checkbox"
      />
    )

    const control = screen.getByRole('checkbox', { name: 'Enable backups' })
    expect(control).toHaveAttribute('data-slot', 'checkbox')
    expect(control).toHaveAttribute('data-state', 'checked')
    expect(control).toHaveAttribute('aria-checked', 'true')
    expect(control).toHaveClass('custom-checkbox', 'data-[state=checked]:bg-primary')
    expect(control.querySelector('[data-slot="checkbox-indicator"]')).toBeTruthy()
  })

  it('updates a controlled checkbox through its change callback', () => {
    render(<ControlledCheckbox />)

    const control = screen.getByRole('checkbox', { name: 'Accept terms' })
    expect(control).toHaveAttribute('aria-checked', 'false')
    expect(control).toHaveAttribute('data-state', 'unchecked')

    fireEvent.click(control)

    expect(control).toHaveAttribute('aria-checked', 'true')
    expect(control).toHaveAttribute('data-state', 'checked')
    expect(control.querySelector('[data-slot="checkbox-indicator"]')).toBeTruthy()
  })

  it('toggles a focused checkbox with Space', () => {
    render(<ControlledCheckbox />)

    const control = screen.getByRole('checkbox', { name: 'Accept terms' })
    control.focus()
    pressSpace(control)

    expect(control).toHaveAttribute('aria-checked', 'true')
  })

  it('preserves indeterminate state and reports a press as checked', () => {
    const onCheckedChange = vi.fn()
    render(
      <Checkbox
        aria-label="Select all"
        checked="indeterminate"
        onCheckedChange={onCheckedChange}
      />
    )

    const control = screen.getByRole('checkbox', { name: 'Select all' })
    expect(control).toHaveAttribute('aria-checked', 'mixed')
    expect(control).toHaveAttribute('data-indeterminate', '')
    expect(control).toHaveAttribute('data-state', 'unchecked')
    expect(control.querySelector('[data-slot="checkbox-indicator"]')).toBeNull()

    fireEvent.click(control)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('keeps label htmlFor association for existing call sites', () => {
    render(
      <label htmlFor="terms-checkbox">
        <Checkbox id="terms-checkbox" aria-label="Terms" checked={false} onCheckedChange={() => {}} />
        Terms
      </label>
    )

    fireEvent.click(screen.getByText('Terms'))
    expect(screen.getByRole('checkbox', { name: 'Terms' })).toBeInTheDocument()
  })
})

describe('agent snapshot', () => {
  it('finds the named controls and can change them', async () => {
    render(<NamedControls />)

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== 'more')
    for (const entry of components) {
      expect(entry.label, `${entry.component} has no name`).toBeTruthy()
    }
    expect(components.map((entry) => entry.component)).toEqual(
      expect.arrayContaining(['switch', 'checkbox'])
    )
    expect(components.map((entry) => entry.label)).toEqual(
      expect.arrayContaining(['Agent switch', 'Agent checkbox'])
    )

    let result: Awaited<ReturnType<typeof agent.act>>
    await act(async () => {
      result = await agent.act({
        steps: [{ ref: 'Agent switch', action: 'setChecked', args: [true] }],
      })
    })
    expect(result!.ok, result!.error?.message).toBe(true)
    expect(screen.getByRole('switch', { name: 'Agent switch' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })
})
