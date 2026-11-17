import { useCallback, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { AppLocale } from '../../lib/i18n'
import { trackEvent } from '../../lib/telemetry'
import type { VaultEntry } from '../../types'
import { isMarkdownEntry } from '../../utils/typeDefinitions'
import { NoteListContextMenuNode, NoteListRenameDialog } from './NoteListContextMenuView'

export type NoteListContextMenuState = {
  x: number
  y: number
  entry: VaultEntry
}

interface NoteListContextMenuParams {
  locale?: AppLocale
  onEnterNeighborhood?: (entry: VaultEntry) => void
  onOpenInNewWindow?: (entry: VaultEntry) => void
  onRenameFilename?: (path: string, newFilenameStem: string) => void
  onArchivePaths?: (paths: string[]) => void
  onDeletePaths?: (paths: string[]) => void
  onExportPdf?: (entry: VaultEntry) => void
  onToggleFavorite?: (path: string) => void
  onToggleOrganized?: (path: string) => void
  onRevealFile?: (path: string) => void
  onCopyFilePath?: (path: string) => void
  canCopyGitUrl?: (entry: VaultEntry) => boolean
  onCopyGitUrl?: (entry: VaultEntry) => void
}

function hasNoteListContextActions(options: NoteListContextMenuParams & { entry: VaultEntry }) {
  const {
    entry,
    onEnterNeighborhood,
    onOpenInNewWindow,
    onRenameFilename,
    onArchivePaths,
    onDeletePaths,
    onExportPdf,
    onToggleFavorite,
    onToggleOrganized,
    onRevealFile,
    onCopyFilePath,
    canCopyGitUrl,
    onCopyGitUrl,
  } = options
  return [
    onOpenInNewWindow,
    onRenameFilename && isMarkdownEntry(entry),
    onEnterNeighborhood && entry.fileKind !== 'binary',
    onExportPdf && isMarkdownEntry(entry),
    onArchivePaths && !entry.archived,
    onDeletePaths,
    onToggleFavorite,
    onToggleOrganized && isMarkdownEntry(entry),
    onRevealFile,
    onCopyFilePath,
    onCopyGitUrl && canCopyGitUrl?.(entry),
  ].some(Boolean)
}

const MENU_VIEWPORT_PADDING = 8

function toMenuAnchor(event: { clientX: number; clientY: number }) {
  const styles = getComputedStyle(document.documentElement)
  const candidates = [
    styles.getPropertyValue('--tolaria-overlay-zoom-factor').trim(),
    styles.getPropertyValue('zoom').trim(),
    document.documentElement.style.getPropertyValue('zoom').trim(),
  ]
  let zoom = 1
  for (const value of candidates) {
    if (!value || value === 'normal') continue
    const parsed = Number.parseFloat(value)
    const nextZoom = value.endsWith('%') ? parsed / 100 : parsed
    if (Number.isFinite(nextZoom) && nextZoom > 0) {
      zoom = nextZoom
      break
    }
  }
  const width = (window.visualViewport?.width ?? window.innerWidth) / zoom
  const height = (window.visualViewport?.height ?? window.innerHeight) / zoom
  const clamp = (value: number, viewportSize: number) => Math.min(
    Math.max(value / zoom, MENU_VIEWPORT_PADDING),
    Math.max(MENU_VIEWPORT_PADDING, viewportSize - MENU_VIEWPORT_PADDING),
  )
  return { x: clamp(event.clientX, width), y: clamp(event.clientY, height) }
}

export function useNoteListContextMenu(options: NoteListContextMenuParams) {
  const {
    locale = 'en',
    onEnterNeighborhood,
    onOpenInNewWindow,
    onRenameFilename,
    onArchivePaths,
    onDeletePaths,
    onExportPdf,
    onToggleFavorite,
    onToggleOrganized,
    onRevealFile,
    onCopyFilePath,
    canCopyGitUrl,
    onCopyGitUrl,
  } = options
  const [ctxMenu, setCtxMenu] = useState<NoteListContextMenuState | null>(null)
  const [renameEntry, setRenameEntry] = useState<VaultEntry | null>(null)
  const ctxMenuRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const closeContextMenu = useCallback(() => {
    setCtxMenu(null)
  }, [])
  const closeRenameDialog = useCallback(() => {
    setRenameEntry(null)
  }, [])
  const requestRename = useCallback((entry: VaultEntry) => {
    setRenameEntry(entry)
  }, [])
  const submitRename = useCallback(
    (newFilenameStem: string) => {
    if (!renameEntry) return
    onRenameFilename?.(renameEntry.path, newFilenameStem)
    setRenameEntry(null)
    },
    [onRenameFilename, renameEntry],
  )

  const handleNoteContextMenu = useCallback(
    (entry: VaultEntry, event: ReactMouseEvent) => {
      if (
        !hasNoteListContextActions({
      entry,
      onEnterNeighborhood,
      onOpenInNewWindow,
      onRenameFilename,
      onArchivePaths,
      onDeletePaths,
      onExportPdf,
      onToggleFavorite,
      onToggleOrganized,
      onRevealFile,
      onCopyFilePath,
      canCopyGitUrl,
      onCopyGitUrl,
        })
      )
        return
    event.preventDefault()
    event.stopPropagation()
    returnFocusRef.current = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
    trackEvent('note_item_context_menu_opened')
    setCtxMenu({ ...toMenuAnchor(event), entry })
    },
    [
    onArchivePaths,
    onCopyFilePath,
    canCopyGitUrl,
    onDeletePaths,
    onEnterNeighborhood,
    onExportPdf,
    onRenameFilename,
    onOpenInNewWindow,
    onCopyGitUrl,
    onRevealFile,
    onToggleFavorite,
    onToggleOrganized,
    ],
  )

  const contextMenuNode = (
    <>
      <NoteListContextMenuNode
        ctxMenu={ctxMenu}
        ctxMenuRef={ctxMenuRef}
        locale={locale}
        returnFocusRef={returnFocusRef}
        onEnterNeighborhood={onEnterNeighborhood}
        onOpenInNewWindow={onOpenInNewWindow}
        onRequestRename={onRenameFilename ? requestRename : undefined}
        onArchivePaths={onArchivePaths}
        onDeletePaths={onDeletePaths}
        onExportPdf={onExportPdf}
        onToggleFavorite={onToggleFavorite}
        onToggleOrganized={onToggleOrganized}
        onRevealFile={onRevealFile}
        onCopyFilePath={onCopyFilePath}
        canCopyGitUrl={canCopyGitUrl}
        onCopyGitUrl={onCopyGitUrl}
        onClose={closeContextMenu}
      />
      <NoteListRenameDialog entry={renameEntry} locale={locale} onClose={closeRenameDialog} onRename={submitRename} />
    </>
  )

  return {
    handleNoteContextMenu,
    contextMenuNode,
  }
}
