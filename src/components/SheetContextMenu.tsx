import { useEffect, useRef, useState } from 'react'
import {
  createMenuController,
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
} from '@ui-sdk/react/menu'
import { getDocumentZoom } from '../extensions/zoomCursorFix'
import { translate, type AppLocale } from '../lib/i18n'
import { elementCoordinateScale } from '../utils/sheetPointerCoordinates'
import type { SheetContextMenuState } from '../utils/sheetContextMenuState'

interface SheetContextMenuProps {
  locale: AppLocale
  state: SheetContextMenuState
  onBold: () => void
  onClearFormatting: () => void
  onClose: () => void
  onDeleteColumn: () => void
  onDeleteRow: () => void
  onDecreaseDecimals: () => void
  onFreezeColumns: () => void
  onFreezeRows: () => void
  onIncreaseDecimals: () => void
  onInsertColumnLeft: () => void
  onInsertColumnRight: () => void
  onInsertRowAbove: () => void
  onInsertRowBelow: () => void
  onItalic: () => void
  onNumberFormat(format: string): void
  onToggleWrapText: () => void
  onUnfreezeColumns: () => void
  onUnfreezeRows: () => void
}

const SHEET_MENU_EDGE_PADDING = 8

function sheetMenuAnchor(state: SheetContextMenuState, container: HTMLElement | null) {
  if (!container) return { x: state.left, y: state.top }
  const zoom = getDocumentZoom()
  const rect = container.getBoundingClientRect()
  const scale = elementCoordinateScale(container, rect, zoom)
  const viewportWidth = (window.visualViewport?.width ?? window.innerWidth) / zoom
  const viewportHeight = (window.visualViewport?.height ?? window.innerHeight) / zoom
  const clamp = (value: number, size: number) => Math.min(
    Math.max(value, SHEET_MENU_EDGE_PADDING),
    Math.max(SHEET_MENU_EDGE_PADDING, size - SHEET_MENU_EDGE_PADDING),
  )
  return {
    x: clamp(rect.left * scale.x + state.left, viewportWidth),
    y: clamp(rect.top * scale.y + state.top, viewportHeight),
  }
}

function runSheetMenuAction(options: SheetContextMenuProps, value: string) {
  if (value.startsWith('number-format:')) {
    options.onNumberFormat(value.slice('number-format:'.length))
    return
  }
  const actions: Record<string, () => void> = {
    bold: options.onBold,
    clearFormatting: options.onClearFormatting,
    decreaseDecimals: options.onDecreaseDecimals,
    deleteColumn: options.onDeleteColumn,
    deleteRow: options.onDeleteRow,
    freezeColumns: options.onFreezeColumns,
    freezeRows: options.onFreezeRows,
    increaseDecimals: options.onIncreaseDecimals,
    insertColumnLeft: options.onInsertColumnLeft,
    insertColumnRight: options.onInsertColumnRight,
    insertRowAbove: options.onInsertRowAbove,
    insertRowBelow: options.onInsertRowBelow,
    italic: options.onItalic,
    toggleWrapText: options.onToggleWrapText,
    unfreezeColumns: options.onUnfreezeColumns,
    unfreezeRows: options.onUnfreezeRows,
  }
  actions[value]?.()
}

function SheetContextMenuItem({ action, children }: { action: string; children: string }) {
  return <MenuItem className="sheet-context-menu__item" value={action}>{children}</MenuItem>
}

export function SheetContextMenu(options: SheetContextMenuProps) {
  const { onClose, state } = options
  const [controller] = useState(() => createMenuController<SheetContextMenuState>())
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = hostRef.current?.parentElement ?? null
    void controller.open({
      payload: state,
      anchor: sheetMenuAnchor(state, container),
    })
    return () => { controller.close() }
  }, [controller, state])

  return (
    <>
      <div ref={hostRef} hidden />
      <Menu
        controller={controller}
        onAction={(value) => runSheetMenuAction(options, value)}
        onOpenChange={(open) => { if (!open) onClose() }}
      >
        <MenuContent
        aria-label={`${state.columnName}${state.row}`}
        className="w-[220px] max-h-[360px] overflow-y-auto rounded-md border bg-popover p-1 shadow-md"
        collisionPadding={SHEET_MENU_EDGE_PADDING}
        data-testid="sheet-context-menu"
        data-anchor-x={state.left}
        data-anchor-y={state.top}
        finalFocus={() => hostRef.current?.parentElement ?? undefined}
        onContextMenu={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
        onPointerDown={(event) => { event.stopPropagation() }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.stopPropagation()
        }}
      >
        <SheetStructureGroups options={options} />
        <SheetFormattingGroups options={options} />
        </MenuContent>
      </Menu>
    </>
  )
}

function SheetStructureGroups({ options }: { options: SheetContextMenuProps }) {
  const { locale, state } = options
  return <>
    <MenuGroup className="sheet-context-menu__group">
      <SheetContextMenuItem action="insertRowAbove">{translate(locale, 'editor.sheet.context.insertRowAbove')}</SheetContextMenuItem>
      <SheetContextMenuItem action="insertRowBelow">{translate(locale, 'editor.sheet.context.insertRowBelow')}</SheetContextMenuItem>
      <SheetContextMenuItem action="insertColumnLeft">{translate(locale, 'editor.sheet.context.insertColumnLeft')}</SheetContextMenuItem>
      <SheetContextMenuItem action="insertColumnRight">{translate(locale, 'editor.sheet.context.insertColumnRight')}</SheetContextMenuItem>
      <SheetContextMenuItem action="deleteRow">{translate(locale, 'editor.sheet.context.deleteRow', { row: String(state.row) })}</SheetContextMenuItem>
      <SheetContextMenuItem action="deleteColumn">{translate(locale, 'editor.sheet.context.deleteColumn', { column: state.columnName })}</SheetContextMenuItem>
    </MenuGroup>
    <MenuGroup className="sheet-context-menu__group">
      <SheetContextMenuItem action="freezeRows">{translate(locale, 'editor.sheet.context.freezeRows', { row: String(state.row) })}</SheetContextMenuItem>
      <SheetContextMenuItem action="freezeColumns">{translate(locale, 'editor.sheet.context.freezeColumns', { column: state.columnName })}</SheetContextMenuItem>
      {state.frozenRows > 0 && <SheetContextMenuItem action="unfreezeRows">{translate(locale, 'editor.sheet.context.unfreezeRows')}</SheetContextMenuItem>}
      {state.frozenColumns > 0 && <SheetContextMenuItem action="unfreezeColumns">{translate(locale, 'editor.sheet.context.unfreezeColumns')}</SheetContextMenuItem>}
    </MenuGroup>
  </>
}

function SheetFormattingGroups({ options }: { options: SheetContextMenuProps }) {
  const { locale, state } = options
  const numberFormats = [
    ['general', 'editor.sheet.context.auto'],
    ['#,##0.00', 'editor.sheet.context.number'],
    ['0.00%', 'editor.sheet.context.percentage'],
    ['"$"#,##0.00', 'editor.sheet.context.currencyUsd'],
    ['"\u20ac"#,##0.00', 'editor.sheet.context.currencyEur'],
  ] as const
  return <>
    <MenuGroup className="sheet-context-menu__group">
      {numberFormats.map(([format, key]) => (
        <SheetContextMenuItem key={format} action={`number-format:${format}`}>{translate(locale, key)}</SheetContextMenuItem>
      ))}
    </MenuGroup>
    <MenuGroup className="sheet-context-menu__group">
      <SheetContextMenuItem action="decreaseDecimals">{translate(locale, 'editor.sheet.context.decreaseDecimals')}</SheetContextMenuItem>
      <SheetContextMenuItem action="increaseDecimals">{translate(locale, 'editor.sheet.context.increaseDecimals')}</SheetContextMenuItem>
    </MenuGroup>
    <MenuGroup className="sheet-context-menu__group">
      <SheetContextMenuItem action="bold">{translate(locale, 'editor.sheet.context.bold')}</SheetContextMenuItem>
      <SheetContextMenuItem action="italic">{translate(locale, 'editor.sheet.context.italic')}</SheetContextMenuItem>
      <SheetContextMenuItem action="toggleWrapText">{translate(locale, state.isWrapped ? 'editor.sheet.context.unwrapText' : 'editor.sheet.context.wrapText')}</SheetContextMenuItem>
      <SheetContextMenuItem action="clearFormatting">{translate(locale, 'editor.sheet.context.clearFormatting')}</SheetContextMenuItem>
    </MenuGroup>
  </>
}
