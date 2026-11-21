import { useCallback, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { FolderNode } from '../../types'
import type { FolderFileActions } from '../../hooks/useFileActions'
import { requestCreateNoteInFolder } from '../../hooks/noteCreationRequests'

interface UseFolderContextMenuInput {
  onDeleteFolder?: (folderPath: string, rootPath?: string) => void
  folderFileActions?: FolderFileActions
  onCreateFolder?: (folderPath: string, rootPath?: string) => void
  onStartRenameFolder?: (folderPath: string, rootPath?: string) => void
  canRenameDeleteFolder?: (folderPath: string, rootPath?: string) => boolean
}

interface FolderMenuTarget {
  path: string
  rootPath?: string
}

interface FolderMenuOpenState {
  target: FolderMenuTarget
  x: number
  y: number
}

const MENU_VIEWPORT_PADDING = 8

function readOverlayZoom(): number {
  const styles = getComputedStyle(document.documentElement)
  const candidates = [
    styles.getPropertyValue('--tolaria-overlay-zoom-factor').trim(),
    styles.getPropertyValue('zoom').trim(),
    document.documentElement.style.getPropertyValue('zoom').trim(),
  ]
  for (const value of candidates) {
    if (!value || value === 'normal') continue
    const parsed = Number.parseFloat(value)
    const zoom = value.endsWith('%') ? parsed / 100 : parsed
    if (Number.isFinite(zoom) && zoom > 0) return zoom
  }
  return 1
}

function toMenuAnchor(event: { clientX: number; clientY: number }) {
  const zoom = readOverlayZoom()
  const width = (window.visualViewport?.width ?? window.innerWidth) / zoom
  const height = (window.visualViewport?.height ?? window.innerHeight) / zoom
  const clamp = (value: number, viewportSize: number) => Math.min(
    Math.max(value / zoom, MENU_VIEWPORT_PADDING),
    Math.max(MENU_VIEWPORT_PADDING, viewportSize - MENU_VIEWPORT_PADDING),
  )
  return { x: clamp(event.clientX, width), y: clamp(event.clientY, height) }
}

export function useFolderContextMenu({
  onDeleteFolder,
  folderFileActions,
  onCreateFolder,
  onStartRenameFolder,
  canRenameDeleteFolder,
}: UseFolderContextMenuInput) {
  const [contextMenu, setContextMenu] = useState<FolderMenuOpenState | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const closeContextMenu = useCallback(() => setContextMenu(null), [])

  const openMenuAt = useCallback((node: FolderNode, anchor: { x: number; y: number }) => {
    setContextMenu({ target: { path: node.path, rootPath: node.rootPath }, ...anchor })
  }, [])

  const openMenuAtElement = useCallback((node: FolderNode, element: HTMLElement) => {
    const rect = element.getBoundingClientRect()
    openMenuAt(node, toMenuAnchor({ clientX: rect.right, clientY: rect.bottom }))
  }, [openMenuAt])

  const handleOpenMenu = useCallback((node: FolderNode, event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const anchor = toMenuAnchor(event)
    openMenuAt(node, anchor)
  }, [openMenuAt])

  const handleCreateNoteFromMenu = useCallback((folderPath: string, rootPath?: string) => {
    closeContextMenu()
    requestCreateNoteInFolder(folderPath, rootPath)
  }, [closeContextMenu])

  const handleCreateFolderFromMenu = useCallback((folderPath: string, rootPath?: string) => {
    closeContextMenu()
    onCreateFolder?.(folderPath, rootPath)
  }, [closeContextMenu, onCreateFolder])

  const handleRenameFromMenu = useCallback((folderPath: string, rootPath?: string) => {
    closeContextMenu()
    onStartRenameFolder?.(folderPath, rootPath)
  }, [closeContextMenu, onStartRenameFolder])

  const handleDeleteFromMenu = useCallback((folderPath: string, rootPath?: string) => {
    closeContextMenu()
    onDeleteFolder?.(folderPath, rootPath)
  }, [closeContextMenu, onDeleteFolder])

  const handleRevealFromMenu = useCallback((folderPath: string, rootPath?: string) => {
    closeContextMenu()
    folderFileActions?.revealFolder(folderPath, rootPath)
  }, [closeContextMenu, folderFileActions])

  const handleCopyPathFromMenu = useCallback((folderPath: string, rootPath?: string) => {
    closeContextMenu()
    folderFileActions?.copyFolderPath(folderPath, rootPath)
  }, [closeContextMenu, folderFileActions])

  const menu = useMemo(() => contextMenu ? {
    path: contextMenu.target.path,
    rootPath: contextMenu.target.rootPath,
    x: contextMenu.x,
    y: contextMenu.y,
    canRenameDelete: canRenameDeleteFolder?.(contextMenu.target.path, contextMenu.target.rootPath) ?? true,
  } : null, [canRenameDeleteFolder, contextMenu])

  return {
    closeContextMenu,
    contextMenu: menu,
    handleCopyPathFromMenu,
    handleCreateFolderFromMenu,
    handleCreateNoteFromMenu,
    handleDeleteFromMenu,
    handleOpenMenu,
    handleRevealFromMenu,
    handleRenameFromMenu,
    menuRef,
    openMenuAtElement,
  }
}
