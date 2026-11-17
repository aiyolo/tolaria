import { Check } from '@phosphor-icons/react'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import type { ReactElement, ReactNode } from 'react'
import {
  MARKDOWN_HIGHLIGHT_COLORS,
  type MarkdownHighlightColor,
} from '../utils/markdownHighlightMarkdown'
import { colorLabel, useDocumentLocale } from './markdownHighlightControlState'
import {
  applyMarkdownHighlightColor,
  type HighlightControlSource,
  type HighlightEditor,
  type HighlightRange,
} from './markdownHighlightModel'

interface MarkdownHighlightColorMenuProps {
  currentColor: MarkdownHighlightColor
  editor: HighlightEditor
  onOpenChange?: (open: boolean) => void
  open?: boolean
  range: HighlightRange | null
  source: HighlightControlSource
  trigger: ReactNode
}

const menuContentClass = 'min-w-36 rounded-md border bg-popover p-1 text-popover-foreground shadow-md'
const menuItemClass = 'relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground'

export function MarkdownHighlightColorMenu(props: MarkdownHighlightColorMenuProps) {
  const { currentColor, editor, onOpenChange, open, range, source, trigger } = props
  const locale = useDocumentLocale()

  return (
    <Menu onOpenChange={onOpenChange} open={open}>
      <MenuTrigger render={trigger as ReactElement<Record<string, unknown>>} />
      <MenuContent align="end" className={menuContentClass}>
        {MARKDOWN_HIGHLIGHT_COLORS.map(color => (
          <MenuItem
            key={color}
            value={color}
            className={menuItemClass}
            onSelect={() => applyMarkdownHighlightColor(editor, color, range, source)}
          >
            <span
              aria-hidden="true"
              className={`markdown-highlight-color-swatch markdown-highlight-color-swatch--${color}`}
            />
            <span>{colorLabel(locale, color)}</span>
            {currentColor === color && <Check aria-hidden="true" className="ml-auto" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
