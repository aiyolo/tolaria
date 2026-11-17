import { useState, useRef, useCallback, useEffect } from 'react'
import {
  ColorPicker,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from '@ui-sdk/react/color-picker'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { isValidCssColor, toHexColor } from '../utils/colorUtils'
import { useAppLocale } from '../hooks/useAppPreferences'
import { translate } from '../lib/i18n'

const COLOR_PRESETS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e',
  '#0ea5e9', '#6366f1', '#a855f7', '#ec4899',
]

export function ColorSwatch({ color, onChange }: {
  color: string
  onChange?: (hex: string) => void
}) {
  const hex = toHexColor(color) ?? '#000000'
  const appLocale = useAppLocale()

  return (
    <span className="inline-flex shrink-0 items-center">
      <ColorPicker
        aria-label={translate(appLocale, 'viewDialog.selectedColor', { color })}
        value={hex}
        format="hex"
        onValueChange={(next) => onChange?.(next)}
      >
        <Popover>
          <PopoverTrigger
            type="button"
            className="relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[3px] border border-border p-0 transition-shadow hover:ring-1 hover:ring-primary focus:outline-none focus:ring-2 focus:ring-primary"
            style={{ background: color }}
            title={translate(appLocale, 'customize.color')}
            aria-label={translate(appLocale, 'viewDialog.selectedColor', { color })}
            data-testid="color-swatch"
          />
          <PopoverContent className="w-56 space-y-2 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-md">
            <PopoverTitle>{translate(appLocale, 'customize.color')}</PopoverTitle>
            <ColorPickerSlider
              channel="hue"
              className="relative h-2 w-full rounded-full [--color-slider-background:linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)]"
            >
              <ColorPickerSliderThumb className="size-3 rounded-full border-2 border-white bg-[var(--color-picker-color)]" />
            </ColorPickerSlider>
            <ColorPickerInput
              aria-label={translate(appLocale, 'customize.color')}
              className="w-full rounded border border-ring bg-muted px-2 py-1 text-[12px] text-foreground outline-none focus:border-primary"
            />
            <ColorPickerSwatches aria-label={translate(appLocale, 'customize.color')} className="grid grid-cols-8 gap-1">
              {COLOR_PRESETS.map((preset) => (
                <ColorPickerSwatchItem
                  key={preset}
                  value={preset}
                  className="aspect-square w-full cursor-pointer rounded-[3px] border-0 [background:var(--color-picker-color)] data-[selected]:outline data-[selected]:outline-2 data-[selected]:outline-primary"
                />
              ))}
            </ColorPickerSwatches>
          </PopoverContent>
        </Popover>
      </ColorPicker>
    </span>
  )
}

/**
 * Editable text field with an inline color swatch.
 * The swatch only appears when the value is a valid CSS color.
 */
interface ColorEditableValueProps {
  value: string
  isEditing: boolean
  onStartEdit: () => void
  onSave: (newValue: string) => void
  onCancel: () => void
}

export function ColorEditableValue({ value, isEditing, onStartEdit, onSave, onCancel }: ColorEditableValueProps) {
  const [editValue, setEditValue] = useState(value)
  const showSwatch = isValidCssColor(isEditing ? editValue : value)
  const handlePickerChange = useCallback((hex: string) => {
    if (isEditing) setEditValue(hex)
    onSave(hex)
  }, [isEditing, onSave])

  if (isEditing) {
    return (
      <EditableColorValue
        editValue={editValue}
        onCancel={onCancel}
        onChange={setEditValue}
        onPickerChange={handlePickerChange}
        onSave={onSave}
        showSwatch={showSwatch}
        value={value}
      />
    )
  }

  return (
    <ReadonlyColorValue
      onPickerChange={handlePickerChange}
      onStartEdit={onStartEdit}
      showSwatch={showSwatch}
      value={value}
    />
  )
}

function EditableColorValue({
  editValue,
  onCancel,
  onChange,
  onPickerChange,
  onSave,
  showSwatch,
  value,
}: {
  editValue: string
  onCancel: () => void
  onChange: (value: string) => void
  onPickerChange: (hex: string) => void
  onSave: (newValue: string) => void
  showSwatch: boolean
  value: string
}) {
  const textInputRef = useRef<HTMLInputElement>(null)

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') onSave(editValue)
    else if (e.key === 'Escape') {
      onChange(value)
      onCancel()
    }
  }

  useEffect(() => {
    textInputRef.current?.focus()
  }, [])

  return (
    <span className="flex w-full items-center gap-1.5">
      {showSwatch && <ColorSwatch color={editValue} onChange={onPickerChange} />}
      <input
        ref={textInputRef}
        className="w-full rounded border border-ring bg-muted px-2 py-1 text-[12px] text-foreground outline-none focus:border-primary"
        type="text"
        value={editValue}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => onSave(editValue)}
        data-testid="color-text-input"
      />
    </span>
  )
}

function ReadonlyColorValue({
  onPickerChange,
  onStartEdit,
  showSwatch,
  value,
}: {
  onPickerChange: (hex: string) => void
  onStartEdit: () => void
  showSwatch: boolean
  value: string
}) {
  const appLocale = useAppLocale()
  return (
    <span className="inline-flex h-6 min-w-0 items-center gap-1.5">
      {showSwatch && <ColorSwatch color={value} onChange={onPickerChange} />}
      <button
        type="button"
        className="min-w-0 cursor-pointer truncate rounded border-0 bg-transparent px-1 text-left text-[12px] text-secondary-foreground transition-colors hover:bg-muted"
        onClick={onStartEdit}
        title={value || translate(appLocale, 'customize.color')}
      >
        {value || '\\u2014'}
      </button>
    </span>
  )
}
