import type { RefObject } from 'react'
import { Palette, PencilSimple, Trash } from '@phosphor-icons/react'
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator } from '@ui-sdk/react/menu'
import { Input } from '@/components/ui/input'
import type { ViewDefinition, ViewFile } from '../../types'
import { translate, type AppLocale } from '../../lib/i18n'
import { TypeCustomizePopover } from '../TypeCustomizePopover'
import { getContextMenuPositionStyle } from '../contextMenuPosition'
import { useSidebarInlineRenameInput } from './sidebarHooks'

export interface MenuPosition {
  x: number
  y: number
}

export type ViewDefinitionPatchHandler = (filename: string, patch: Partial<ViewDefinition>, rootPath?: string) => void

const VIEW_CONTEXT_MENU_SURFACE_CLASSNAME =
  'fixed z-50 inline-flex w-fit max-w-[calc(100vw-16px)] flex-col rounded-md border bg-popover p-1 text-popover-foreground shadow-md'
const VIEW_CONTEXT_MENU_ITEM_CLASSNAME =
  'flex h-auto w-full max-w-full cursor-default items-center justify-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm font-normal'

const MENU_VIEWPORT_PADDING = 8

function readRootZoom(): number {
  const root = document.documentElement
  const candidates = [
    getComputedStyle(root).getPropertyValue('--tolaria-overlay-zoom-factor').trim(),
    getComputedStyle(root).zoom,
    root.style.getPropertyValue('zoom').trim(),
  ]
  for (const value of candidates) {
    if (!value || value === 'normal') continue
    const parsed = Number.parseFloat(value)
    const zoom = value.endsWith('%') ? parsed / 100 : parsed
    if (Number.isFinite(zoom) && zoom > 0) return zoom
  }
  return 1
}

// eslint-disable-next-line react-refresh/only-export-components -- anchor helper co-located with the menu it positions
export function toSidebarMenuAnchor(point: MenuPosition): MenuPosition {
  const zoom = readRootZoom()
  const width = (window.visualViewport?.width ?? window.innerWidth) / zoom
  const height = (window.visualViewport?.height ?? window.innerHeight) / zoom
  const clamp = (value: number, size: number) =>
    Math.min(Math.max(value, MENU_VIEWPORT_PADDING), Math.max(MENU_VIEWPORT_PADDING, size - MENU_VIEWPORT_PADDING))
  return { x: Math.round(clamp(point.x / zoom, width)), y: Math.round(clamp(point.y / zoom, height)) }
}

const menuSessionKeys = new WeakMap<MenuPosition, number>()
let menuSessionKeySeed = 0

// eslint-disable-next-line react-refresh/only-export-components -- key helper co-located with the menu it remounts
export function getSidebarMenuSessionKey(pos: MenuPosition): number {
  const existing = menuSessionKeys.get(pos)
  if (existing !== undefined) return existing
  menuSessionKeySeed += 1
  menuSessionKeys.set(pos, menuSessionKeySeed)
  return menuSessionKeySeed
}

function updateViewDefinition(
  view: ViewFile,
  patch: Partial<ViewDefinition>,
  onUpdateViewDefinition: ViewDefinitionPatchHandler,
) {
  if (view.rootPath) onUpdateViewDefinition(view.filename, patch, view.rootPath)
  else onUpdateViewDefinition(view.filename, patch)
}

export function ViewRenameInput({
  initialValue,
  locale,
  onCancel,
  onSubmit,
}: {
  initialValue: string
  locale: AppLocale
  onCancel: () => void
  onSubmit: (value: string) => void
}) {
  const { handleKeyDown, inputRef, setValue, submitValue, value } = useSidebarInlineRenameInput({
    initialValue,
    onCancel,
    onSubmit: (value) => {
      onSubmit(value)
      return true
    },
  })

  return (
    <Input
      ref={inputRef}
      aria-label={translate(locale, 'sidebar.view.name')}
      className="h-6 min-w-0 flex-1 rounded border-primary bg-background px-1.5 py-0 text-[13px] font-medium"
      value={value}
      onBlur={() => {
        void submitValue()
      }}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={handleKeyDown}
    />
  )
}

export function ViewContextMenu(options: {
  pos: MenuPosition | null
  canCustomize: boolean
  canDelete: boolean
  canEdit: boolean
  locale: AppLocale
  innerRef: RefObject<HTMLDivElement | null>
  onCustomize: () => void
  onDelete: () => void
  onEdit: () => void
}) {
  const { pos, canCustomize, canDelete, canEdit, locale, innerRef, onCustomize, onDelete, onEdit } = options
  if (!pos || (!canEdit && !canCustomize && !canDelete)) return null

  const anchor = toSidebarMenuAnchor(pos)
  const runAction = (value: string) => {
    if (value === 'edit') onEdit()
    else if (value === 'customize') onCustomize()
    else if (value === 'delete') onDelete()
  }

  return (
    <Menu key={getSidebarMenuSessionKey(pos)} defaultOpen onAction={runAction}>
      <MenuContent
        ref={innerRef}
        anchor={anchor}
        collisionPadding={MENU_VIEWPORT_PADDING}
        aria-label={translate(locale, 'sidebar.group.views')}
        className={VIEW_CONTEXT_MENU_SURFACE_CLASSNAME}
        data-testid="sidebar-view-context-menu"
        data-anchor-x={anchor.x}
        data-anchor-y={anchor.y}
      >
        {canEdit && (
          <MenuItem value="edit" className={VIEW_CONTEXT_MENU_ITEM_CLASSNAME}>
            <MenuItemIcon>
              <PencilSimple size={14} />
            </MenuItemIcon>
            {translate(locale, 'sidebar.action.editView')}
          </MenuItem>
        )}
        {canCustomize && (
          <MenuItem value="customize" className={VIEW_CONTEXT_MENU_ITEM_CLASSNAME}>
            <MenuItemIcon>
              <Palette size={14} />
            </MenuItemIcon>
            {translate(locale, 'sidebar.action.customizeIconColor')}
          </MenuItem>
        )}
        {canDelete && (
          <>
            <MenuSeparator />
            <MenuItem
              value="delete"
              destructive
              className={`${VIEW_CONTEXT_MENU_ITEM_CLASSNAME} text-destructive hover:text-destructive`}
            >
              <MenuItemIcon>
                <Trash size={14} />
              </MenuItemIcon>
              {translate(locale, 'sidebar.action.deleteView')}
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  )
}

export function ViewCustomizePanel({
  pos,
  view,
  locale,
  innerRef,
  onClose,
  onUpdateViewDefinition,
}: {
  pos: MenuPosition | null
  view: ViewFile
  locale: AppLocale
  innerRef: RefObject<HTMLDivElement | null>
  onClose: () => void
  onUpdateViewDefinition?: ViewDefinitionPatchHandler
}) {
  if (!pos || !onUpdateViewDefinition) return null

  return (
    <div ref={innerRef} className="fixed z-50" style={getContextMenuPositionStyle(pos)}>
      <TypeCustomizePopover
        currentIcon={view.definition.icon}
        currentColor={view.definition.color}
        currentTemplate={null}
        onChangeIcon={(icon) => updateViewDefinition(view, { icon }, onUpdateViewDefinition)}
        onChangeColor={(color) => updateViewDefinition(view, { color }, onUpdateViewDefinition)}
        onChangeTemplate={() => {}}
        onClose={onClose}
        showTemplate={false}
        locale={locale}
      />
    </div>
  )
}
