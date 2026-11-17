import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { Button } from './button'
import { Input } from './input'
import { Textarea } from './textarea'

afterEach(cleanup)

const agent = createAgent()

type AgentChange = 'name' | 'notes'

function AgentHarness({ onAgentChange }: { onAgentChange: (key: AgentChange) => void }) {
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [presses, setPresses] = useState(0)

  return (
    <form>
      <Input
        aria-label="Agent name"
        value={name}
        onValueChange={(value, details) => {
          if (details.source === 'agent') onAgentChange('name')
          setName(value)
        }}
      />
      <Textarea
        aria-label="Agent notes"
        value={notes}
        onValueChange={(value, details) => {
          if (details.source === 'agent') onAgentChange('notes')
          setNotes(value)
        }}
      />
      <Button aria-label="Agent save" onClick={() => setPresses((count) => count + 1)}>
        Save
      </Button>
      <output data-testid="agent-presses">{presses}</output>
    </form>
  )
}

function ControlledInput() {
  const [value, setValue] = useState('')
  return (
    <>
      <Input aria-label="Controlled name" value={value} onValueChange={setValue} />
      <output data-testid="controlled-input-value">{value}</output>
    </>
  )
}

function ControlledTextarea() {
  const [value, setValue] = useState('')
  return (
    <>
      <Textarea aria-label="Controlled notes" value={value} onValueChange={setValue} />
      <output data-testid="controlled-textarea-value">{value}</output>
    </>
  )
}

// jsdom does not synthesize a click from Enter or Space on a focused button;
// dispatching it here stands in for the browser's default activation.
function pressWithKeyboard(button: HTMLElement, key: 'Enter' | ' ') {
  button.focus()
  fireEvent.keyDown(button, { key })
  button.click()
}

describe('ui-sdk button adapter', () => {
  test('keeps the shadcn data attributes, classes and press handler', () => {
    const onClick = vi.fn()
    render(
      <Button
        aria-label="Save"
        className="custom-button"
        variant="destructive"
        size="icon-sm"
        onClick={onClick}
      >
        Save
      </Button>
    )

    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('data-slot', 'button')
    expect(button).toHaveAttribute('data-variant', 'destructive')
    expect(button).toHaveAttribute('data-size', 'icon-sm')
    expect(button).toHaveClass('custom-button')
    expect(button).toHaveClass('bg-destructive')

    button.focus()
    expect(document.activeElement).toBe(button)
    expect(button).toHaveAttribute('type', 'button')
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('resolves conflicting Tailwind size classes from the caller', () => {
    render(<Button className="h-auto min-h-9">Expandable</Button>)

    const button = screen.getByRole('button', { name: 'Expandable' })
    expect(button).toHaveClass('h-auto', 'min-h-9')
    expect(button).not.toHaveClass('h-9')
  })

  test('stays reachable by Tab and responds to Enter and Space', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Press me</Button>)
    const button = screen.getByRole('button', { name: 'Press me' })

    expect(button.tabIndex).toBe(0)
    pressWithKeyboard(button, 'Enter')
    pressWithKeyboard(button, ' ')
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  test('asChild renders the child element with the button attributes', () => {
    const onClick = vi.fn()
    render(
      <Button asChild variant="outline" size="sm" className="custom-button" onClick={onClick}>
        <a href="#target">Open target</a>
      </Button>
    )

    const link = screen.getByRole('link', { name: 'Open target' })
    expect(link).toHaveAttribute('data-slot', 'button')
    expect(link).toHaveAttribute('data-variant', 'outline')
    expect(link).toHaveAttribute('data-size', 'sm')
    expect(link).toHaveClass('custom-button')
    expect(link).toHaveClass('border')
    fireEvent.click(link)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('ui-sdk input adapter', () => {
  test('uncontrolled input keeps native props and reports typed values', () => {
    const onValueChange = vi.fn()
    render(
      <Input
        aria-label="Nickname"
        className="custom-input"
        defaultValue="Ada"
        onValueChange={onValueChange}
      />
    )
    const input = screen.getByRole('textbox', { name: 'Nickname' }) as HTMLInputElement

    expect(input).toHaveAttribute('data-slot', 'input')
    expect(input).toHaveAttribute('spellcheck', 'false')
    expect(input).toHaveAttribute('autocomplete', 'off')
    expect(input).toHaveClass('custom-input')
    expect(input.value).toBe('Ada')

    fireEvent.input(input, { target: { value: 'Grace' } })
    expect(input.value).toBe('Grace')
    expect(onValueChange).toHaveBeenCalledWith(
      'Grace',
      expect.objectContaining({ reason: 'input-change' })
    )
  })

  test('controlled input follows value and onValueChange', () => {
    render(<ControlledInput />)
    const input = screen.getByRole('textbox', { name: 'Controlled name' }) as HTMLInputElement

    fireEvent.input(input, { target: { value: 'Lin' } })
    expect(input.value).toBe('Lin')
    expect(screen.getByTestId('controlled-input-value')).toHaveTextContent('Lin')
  })

  test('Tab reaches the input and a disabled input is skipped', () => {
    render(
      <>
        <Input aria-label="Reachable input" />
        <Input aria-label="Disabled input" disabled />
      </>
    )
    const reachable = screen.getByRole('textbox', { name: 'Reachable input' })
    const disabled = screen.getByRole('textbox', { name: 'Disabled input' })

    expect(reachable.tabIndex).toBe(0)
    reachable.focus()
    expect(document.activeElement).toBe(reachable)
    expect(disabled).toBeDisabled()
    disabled.focus()
    expect(document.activeElement).not.toBe(disabled)
  })
})

describe('ui-sdk textarea adapter', () => {
  test('uncontrolled textarea keeps native props and reports multiline values', () => {
    const onValueChange = vi.fn()
    render(
      <Textarea
        aria-label="Notes"
        className="custom-textarea"
        defaultValue="first"
        onValueChange={onValueChange}
      />
    )
    const textarea = screen.getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement

    expect(textarea).toHaveAttribute('data-slot', 'textarea')
    expect(textarea).toHaveAttribute('spellcheck', 'false')
    expect(textarea).toHaveAttribute('autocomplete', 'off')
    expect(textarea).toHaveClass('custom-textarea')
    expect(textarea.value).toBe('first')

    fireEvent.input(textarea, { target: { value: 'first\nsecond' } })
    expect(textarea.value).toBe('first\nsecond')
    expect(onValueChange).toHaveBeenCalledWith(
      'first\nsecond',
      expect.objectContaining({ reason: 'input-change' })
    )
  })

  test('controlled textarea follows value and onValueChange', () => {
    render(<ControlledTextarea />)
    const textarea = screen.getByRole('textbox', { name: 'Controlled notes' }) as HTMLTextAreaElement

    fireEvent.input(textarea, { target: { value: 'line one\nline two' } })
    expect(textarea.value).toBe('line one\nline two')
    expect(screen.getByTestId('controlled-textarea-value')).toHaveTextContent('line one')
  })

  test('Tab reaches the textarea and typing can add newlines', () => {
    render(<Textarea aria-label="Keyboard notes" />)
    const textarea = screen.getByRole('textbox', { name: 'Keyboard notes' }) as HTMLTextAreaElement

    expect(textarea.tabIndex).toBe(0)
    textarea.focus()
    expect(document.activeElement).toBe(textarea)
    fireEvent.input(textarea, { target: { value: 'one\ntwo' } })
    expect(textarea.value).toBe('one\ntwo')
  })
})

test('an agent can find, fill and press every adapted control by name', async () => {
  const onAgentChange = vi.fn()
  render(<AgentHarness onAgentChange={onAgentChange} />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ['Agent name', 'Agent notes', 'Agent save']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  const kinds = components.map((entry) => entry.component)
  for (const kind of ['button', 'input', 'textarea']) {
    expect(kinds, `${kind} is missing from the snapshot`).toContain(kind)
  }

  let result!: Awaited<ReturnType<typeof agent.act>>
  await act(async () => {
    result = await agent.act({
      steps: [
        { ref: 'Agent name', action: 'setValue', args: ['Atlas'] },
        { ref: 'Agent notes', action: 'setValue', args: ['Wrote from the agent'] },
        { ref: 'Agent save', action: 'press' },
      ],
    })
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(screen.getByRole('textbox', { name: 'Agent name' })).toHaveValue('Atlas')
  expect(screen.getByRole('textbox', { name: 'Agent notes' })).toHaveValue('Wrote from the agent')
  expect(screen.getByTestId('agent-presses')).toHaveTextContent('1')
  expect(onAgentChange).toHaveBeenCalledWith('name')
  expect(onAgentChange).toHaveBeenCalledWith('notes')
})
