import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ColorSwatch, ColorEditableValue } from './ColorInput'

describe('ColorSwatch', () => {
  it('renders a swatch button with the given color', () => {
    render(<ColorSwatch color="#3b82f6" />)
    const swatch = screen.getByTestId('color-swatch')
    expect(swatch).toBeTruthy()
    expect((swatch as HTMLElement).style.background).toBe('rgb(59, 130, 246)')
  })

  it('uses a named ui-sdk color picker instead of a native color input', () => {
    render(<ColorSwatch color="#ff0000" />)
    expect(document.querySelector('input[type="color"]')).toBeNull()
    expect(screen.getByRole('group', { name: 'Selected color: #ff0000' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Selected color: #ff0000' }).length).toBeGreaterThan(0)
  })

  it('calls onChange when a color is committed in the picker', async () => {
    const onChange = vi.fn()
    render(<ColorSwatch color="#ff0000" onChange={onChange} />)
    fireEvent.click(screen.getByTestId('color-swatch'))

    const hex = await screen.findByRole('textbox', { name: 'Color' })
    fireEvent.change(hex, { target: { value: '#00ff00' } })
    fireEvent.keyDown(hex, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith('#00ff00')
  })
})

describe('ColorEditableValue', () => {
  it('left-aligns the text display in view mode', () => {
    render(<ColorEditableValue value="#3b82f6" isEditing={false} onStartEdit={vi.fn()} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('#3b82f6')).toHaveClass('text-left')
  })

  it('shows swatch when value is a valid hex color', () => {
    render(<ColorEditableValue value="#3b82f6" isEditing={false} onStartEdit={vi.fn()} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByTestId('color-swatch')).toBeTruthy()
  })

  it('does not show swatch when value is not a color', () => {
    render(<ColorEditableValue value="hello world" isEditing={false} onStartEdit={vi.fn()} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByTestId('color-swatch')).toBeNull()
  })

  it('does not show swatch for empty string', () => {
    render(<ColorEditableValue value="" isEditing={false} onStartEdit={vi.fn()} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByTestId('color-swatch')).toBeNull()
  })

  it('shows swatch in edit mode for valid color', () => {
    render(<ColorEditableValue value="#ff0000" isEditing={true} onStartEdit={vi.fn()} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByTestId('color-swatch')).toBeTruthy()
    expect(screen.getByTestId('color-text-input')).toBeTruthy()
  })

  it('updates value when color is picked', async () => {
    const onSave = vi.fn()
    render(<ColorEditableValue value="#ff0000" isEditing={false} onStartEdit={vi.fn()} onSave={onSave} onCancel={vi.fn()} />)
    fireEvent.click(screen.getByTestId('color-swatch'))

    const hex = await screen.findByRole('textbox', { name: 'Color' })
    fireEvent.change(hex, { target: { value: '#00ff00' } })
    fireEvent.keyDown(hex, { key: 'Enter' })

    expect(onSave).toHaveBeenCalledWith('#00ff00')
  })

  it('text field works independently in edit mode', () => {
    const onSave = vi.fn()
    render(<ColorEditableValue value="#ff0000" isEditing={true} onStartEdit={vi.fn()} onSave={onSave} onCancel={vi.fn()} />)
    const textInput = screen.getByTestId('color-text-input') as HTMLInputElement
    fireEvent.change(textInput, { target: { value: '#0000ff' } })
    fireEvent.keyDown(textInput, { key: 'Enter' })
    expect(onSave).toHaveBeenCalledWith('#0000ff')
  })

  it('Escape cancels edit', () => {
    const onCancel = vi.fn()
    render(<ColorEditableValue value="#ff0000" isEditing={true} onStartEdit={vi.fn()} onSave={vi.fn()} onCancel={onCancel} />)
    const textInput = screen.getByTestId('color-text-input') as HTMLInputElement
    fireEvent.keyDown(textInput, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalled()
  })
})
