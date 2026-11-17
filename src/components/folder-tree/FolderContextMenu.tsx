import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import {
  createMenuController,
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
} from '@ui-sdk/react/menu'
import { ClipboardText, FolderOpen, FolderPlus, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { translate, type AppLocale } from '../../lib/i18n'

const folderContextMenuSurfaceClass = 'w-max min-w-[min(11.25rem,calc(100vw-16px))] max-w-[min(22rem,calc(100vw-16px))] rounded-md border bg-popover p-1 shadow-md'
const folderContextMenuItemClass = 'flex h-auto w-full max-w-full cursor-default items-center justify-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm'

type FolderMenuAction = 'create-note' | 'create-folder' | 'reveal' | 'copy-path' | 'rename' | 'delete'

export interface FolderContextMenuState {
  path: string
  rootPath?: string
  canRenameDelete: boolean
  x: number
  y: number
}

interface FolderContextMenuProps {
  menu: FolderContextMenuState | null
  menuRef: RefObject<HTMLDivElement | null>
  onDelete?: (folderPath: string, rootPath?: string) => void
  onReveal?: (folderPath: string, rootPath?: string) => void
  onCopyPath?: (folderPath: string, rootPath?: string) => void
  onCreateFolder?: (folderPath: string, rootPath?: string) => void
  onCreateNote?: (folderPath: string, rootPath?: string) => void
  onRename?: (folderPath: string, rootPath?: string) => void
  locale?: AppLocale
}

function FolderMenuItem({
  action,
  destructive = false,
  icon,
  label,
  testId,
}: {
  action: FolderMenuAction
  destructive?: boolean
  icon: ReactNode
  label: string
  testId?: string
}) {
  return (
    <MenuItem
      value={action}
      destructive={destructive}
      className={`${folderContextMenuItemClass}${destructive ? ' text-destructive hover:text-destructive' : ''}`}
      data-testid={testId}
    >
      <MenuItemIcon>
        <span aria-hidden="true">{icon}</span>
      </MenuItemIcon>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
    </MenuItem>
  )
}

export function FolderContextMenu(props: FolderContextMenuProps) {
  const {
    menu,
    menuRef,
    onDelete,
    onReveal,
    onCopyPath,
    onCreateFolder,
    onCreateNote,
    onRename,
    locale = 'en',
  } = props
  const [controller] = useState(() => createMenuController<FolderContextMenuState>())

  useEffect(() => {
    if (menu) void controller.open({ payload: menu, anchor: { x: menu.x, y: menu.y } })
    else controller.close()
  }, [controller, menu])

  const canRenameDeleteFolder = !!menu && menu.canRenameDelete && menu.path.length > 0
  const hasCreationActions = onCreateNote || onCreateFolder || onReveal || onCopyPath

  const handleAction = (value: string) => {
    const target = menu ?? controller.getPayload()
    if (!target) return
    const actions: Record<FolderMenuAction, ((folderPath: string, rootPath?: string) => void) | undefined> = {
      'create-note': onCreateNote,
      'create-folder': onCreateFolder,
      reveal: onReveal,
      'copy-path': onCopyPath,
      rename: canRenameDeleteFolder ? onRename : undefined,
      delete: canRenameDeleteFolder ? onDelete : undefined,
    }
    actions[value as FolderMenuAction]?.(target.path, target.rootPath)
  }

  return (
    <Menu controller={controller} onAction={handleAction}>
      <MenuContent
        ref={menuRef}
        collisionPadding={8}
        finalFocus="none"
        aria-label={translate(locale, 'sidebar.group.folders')}
        keepMounted
        className={folderContextMenuSurfaceClass}
        data-testid="folder-context-menu"
        data-anchor-x={menu?.x}
        data-anchor-y={menu?.y}
      >
        {onCreateNote && (
          <FolderMenuItem
            action="create-note"
            icon={<Plus size={14} className="shrink-0" />}
            label={translate(locale, 'sidebar.action.createNoteInFolderMenu')}
            testId="create-note-in-folder-menu-item"
          />
        )}
        {onCreateFolder && (
          <FolderMenuItem
            action="create-folder"
            icon={<FolderPlus size={14} className="shrink-0" />}
            label={translate(locale, 'sidebar.action.createFolderInFolderMenu')}
            testId="create-folder-in-folder-menu-item"
          />
        )}
        {onReveal && (
          <FolderMenuItem
            action="reveal"
            icon={<FolderOpen size={14} className="shrink-0" />}
            label={translate(locale, 'sidebar.action.revealFolderMenu')}
            testId="reveal-folder-menu-item"
          />
        )}
        {onCopyPath && (
          <FolderMenuItem
            action="copy-path"
            icon={<ClipboardText size={14} className="shrink-0" />}
            label={translate(locale, 'sidebar.action.copyFolderPathMenu')}
            testId="copy-folder-path-menu-item"
          />
        )}
        {canRenameDeleteFolder && hasCreationActions && <MenuSeparator />}
        {canRenameDeleteFolder && onRename && (
          <FolderMenuItem
            action="rename"
            icon={<PencilSimple size={14} className="shrink-0" />}
            label={translate(locale, 'sidebar.action.renameFolderMenu')}
          />
        )}
        {canRenameDeleteFolder && onDelete && (
          <FolderMenuItem
            action="delete"
            destructive
            icon={<Trash size={14} className="shrink-0" />}
            label={translate(locale, 'sidebar.action.deleteFolderMenu')}
            testId="delete-folder-menu-item"
          />
        )}
      </MenuContent>
    </Menu>
  )
}
