import { Browsers, CaretUpDown, Check, FileText, Table } from '@phosphor-icons/react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  createSelectController,
} from '@ui-sdk/react/select'
import { useState, type ReactNode } from 'react'
import type { FrontmatterValue } from './Inspector'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../lib/i18n'
import {
  LEGACY_NOTE_FORMAT_FRONTMATTER_KEY,
  NOTE_FORMAT_FRONTMATTER_KEY,
  NOTE_FORMAT_SHEET,
  NOTE_FORMAT_TEXT,
  type NoteFormat,
} from '../utils/noteFormat'
import { PROPERTY_CHIP_STYLE } from './propertyChipStyles'
import {
  PROPERTY_PANEL_LABEL_CLASS_NAME,
  PROPERTY_PANEL_LABEL_ICON_SLOT_CLASS_NAME,
  PROPERTY_PANEL_ROW_STYLE,
} from './propertyPanelLayout'

const FORMAT_OPTIONS = [NOTE_FORMAT_TEXT, NOTE_FORMAT_SHEET] as const

interface FormatSelectorProps {
  format: NoteFormat
  locale?: AppLocale
  onDeleteProperty?(key: string): void
  onUpdateProperty?(key: string, value: FrontmatterValue): void
}

function formatLabel(format: NoteFormat, locale: AppLocale): string {
  return translate(locale, format === NOTE_FORMAT_SHEET
    ? 'inspector.properties.formatSheet'
    : 'inspector.properties.formatText')
}

function FormatIcon({ format }: { format: NoteFormat }) {
  const Icon = format === NOTE_FORMAT_SHEET ? Table : FileText
  return <Icon size={14} className="shrink-0" aria-hidden="true" />
}

function FormatRowLabel({ locale }: { locale: AppLocale }) {
  return (
    <span className={PROPERTY_PANEL_LABEL_CLASS_NAME}>
      <span
        className={PROPERTY_PANEL_LABEL_ICON_SLOT_CLASS_NAME}
        data-testid="format-row-icon-slot"
      >
        <Browsers size={14} className="shrink-0" aria-hidden="true" />
      </span>
      <span className="min-w-0 truncate">{translate(locale, 'inspector.properties.displayAs')}</span>
    </span>
  )
}

function formatOptionLabel(format: NoteFormat, locale: AppLocale): ReactNode {
  return (
    <span className="flex min-w-0 items-center gap-2 truncate">
      <FormatIcon format={format} />
      <span>{formatLabel(format, locale)}</span>
    </span>
  )
}

function ReadOnlyFormatSelector({ format, locale }: { format: NoteFormat; locale: AppLocale }) {
  return (
    <div className="grid min-h-7 min-w-0 grid-cols-2 items-center gap-2 px-1.5" style={PROPERTY_PANEL_ROW_STYLE}>
      <FormatRowLabel locale={locale} />
      <div className="flex min-w-0 items-center justify-start">
        <span
          className="inline-flex min-w-0 max-w-full items-center gap-1 truncate text-[12px] font-medium"
          style={PROPERTY_CHIP_STYLE}
          title={formatLabel(format, locale)}
        >
          <FormatIcon format={format} />
          <span className="min-w-0 truncate">{formatLabel(format, locale)}</span>
        </span>
      </div>
    </div>
  )
}

function EditableFormatSelector({
  format,
  locale,
  onDeleteProperty,
  onUpdateProperty,
}: Required<Pick<FormatSelectorProps, 'format' | 'locale' | 'onDeleteProperty' | 'onUpdateProperty'>>) {
  const label = translate(locale, 'inspector.properties.displayAs')
  const [controller] = useState(() => createSelectController<NoteFormat>())

  const updateFormat = (nextFormat: NoteFormat | null) => {
    if (nextFormat === null || nextFormat === format) return
    if (nextFormat === NOTE_FORMAT_TEXT) {
      onDeleteProperty(NOTE_FORMAT_FRONTMATTER_KEY)
      onDeleteProperty(LEGACY_NOTE_FORMAT_FRONTMATTER_KEY)
      return
    }
    onUpdateProperty(NOTE_FORMAT_FRONTMATTER_KEY, NOTE_FORMAT_SHEET)
    onDeleteProperty(LEGACY_NOTE_FORMAT_FRONTMATTER_KEY)
  }

  return (
    <div
      className="grid min-h-7 min-w-0 grid-cols-2 items-center gap-2 px-1.5"
      style={PROPERTY_PANEL_ROW_STYLE}
      data-testid="format-selector"
    >
      <FormatRowLabel locale={locale} />
      <div className="flex min-w-0 items-center justify-start">
        <Select<NoteFormat> value={format} onValueChange={updateFormat} controller={controller}>
          <SelectLabel className="sr-only">{label}</SelectLabel>
          <SelectTrigger
            aria-label={label}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !controller.isOpen()) return
              event.preventDefault()
              const currentIndex = FORMAT_OPTIONS.indexOf(format)
              controller.setValue(FORMAT_OPTIONS[(currentIndex + 1) % FORMAT_OPTIONS.length])
            }}
            className={cn('h-auto max-w-full justify-between gap-1 border-none px-2 shadow-none ring-inset [&_svg]:text-current hover:ring-1 hover:ring-current')}
            style={PROPERTY_CHIP_STYLE}
            render={(props, state) => (
              <Button
                {...props}
                type="button"
                variant="ghost"
                size="sm"
                data-open={state.open ? '' : undefined}
                className={props.className}
                style={props.style}
              >
                <span className="flex min-w-0 items-center gap-1 truncate">
                  <FormatIcon format={format} />
                  <SelectValue className="min-w-0 truncate" />
                </span>
                <CaretUpDown size={14} aria-hidden="true" />
              </Button>
            )}
          />
          <SelectContent
            side="left"
            align="start"
            sideOffset={4}
            className="w-40 overflow-hidden p-1"
            render={(props, state) => (
              <div {...props} data-open={state.open ? '' : undefined} className={props.className} style={props.style} />
            )}
          >
            {FORMAT_OPTIONS.map((option) => (
              <SelectItem
                key={option}
                value={option}
                className={cn('h-auto w-full justify-between px-2 py-1.5 text-left font-normal')}
                render={(props, state) => (
                  <Button
                    {...props}
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-highlighted={state.highlighted ? '' : undefined}
                    className={props.className}
                    style={props.style}
                  >
                    {formatOptionLabel(option, locale)}
                    {option === format ? (
                      <SelectItemIndicator className="shrink-0">
                        <Check size={14} aria-hidden="true" />
                      </SelectItemIndicator>
                    ) : null}
                  </Button>
                )}
              >
                {formatLabel(option, locale)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

export function FormatSelector({
  format,
  locale = 'en',
  onDeleteProperty,
  onUpdateProperty,
}: FormatSelectorProps) {
  if (!onUpdateProperty || !onDeleteProperty) {
    return <ReadOnlyFormatSelector format={format} locale={locale} />
  }

  return (
    <EditableFormatSelector
      format={format}
      locale={locale}
      onDeleteProperty={onDeleteProperty}
      onUpdateProperty={onUpdateProperty}
    />
  )
}
