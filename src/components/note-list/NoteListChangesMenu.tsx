import { useCallback, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { createMenuController, type MenuController } from '@ui-sdk/react/menu'
import type { ModifiedFile, VaultEntry } from '../../types'
import type { AppLocale } from '../../lib/i18n'
import { ChangeConfirmDialog, ChangesContextMenuNode } from './NoteListChangesMenuView'

interface ChangesContextMenuParams {
  isChangesView: boolean
  onDiscardFile?: (relativePath: string) => Promise<void>
  modifiedFiles?: ModifiedFile[]
  locale?: AppLocale
}

type ChangeAction = 'discard' | 'restore'

export type ChangeActionTarget = {
  entry: VaultEntry
  action: ChangeAction
  relativePath: string
}

export type ChangesContextMenuState = {
  x: number
  y: number
  entry: VaultEntry
}

type SetActionTarget = (target: ChangeActionTarget | null) => void

const MENU_VIEWPORT_PADDING = 8

function resolveChangeActionTarget(
  entry: VaultEntry,
  modifiedFiles?: ModifiedFile[],
): ChangeActionTarget | null {
  const file = modifiedFiles?.find(
    (modified) => modified.path === entry.path || entry.path.endsWith(`/${modified.relativePath}`),
  )
  if (!file) return null
  return {
    entry,
    action: file.status === 'deleted' ? 'restore' : 'discard',
    relativePath: file.relativePath,
  }
}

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

function toMenuAnchor(point: { x: number; y: number }): { x: number; y: number } {
  const zoom = readOverlayZoom()
  const width = (window.visualViewport?.width ?? window.innerWidth) / zoom
  const height = (window.visualViewport?.height ?? window.innerHeight) / zoom
  const clamp = (value: number, viewportSize: number) => Math.min(
    Math.max(value / zoom, MENU_VIEWPORT_PADDING),
    Math.max(MENU_VIEWPORT_PADDING, viewportSize - MENU_VIEWPORT_PADDING),
  )
  return { x: clamp(point.x, width), y: clamp(point.y, height) }
}

function useChangeConfirmHandler(
  actionTarget: ChangeActionTarget | null,
  onDiscardFile: ChangesContextMenuParams['onDiscardFile'],
  setActionTarget: SetActionTarget,
): () => Promise<void> {
  return useCallback(async () => {
    if (!actionTarget || !onDiscardFile) return
    await onDiscardFile(actionTarget.relativePath)
    setActionTarget(null)
  }, [actionTarget, onDiscardFile, setActionTarget])
}

function useMenuActionSelection(
  controller: MenuController<ChangesContextMenuState>,
  resolveActionTarget: (entry: VaultEntry) => ChangeActionTarget | null,
  setActionTarget: SetActionTarget,
  fallback: ChangesContextMenuState | null,
): () => void {
  return useCallback(() => {
    const payload = controller.getPayload() ?? fallback
    const target = payload ? resolveActionTarget(payload.entry) : null
    if (!target) return
    setActionTarget(target)
    controller.close()
  }, [controller, fallback, resolveActionTarget, setActionTarget])
}

function activeMenuActionTarget(
  ctxMenu: ChangesContextMenuState | null,
  resolveActionTarget: (entry: VaultEntry) => ChangeActionTarget | null,
): ChangeActionTarget | null {
  return ctxMenu ? resolveActionTarget(ctxMenu.entry) : null
}

export function useChangesContextMenu({
  isChangesView,
  onDiscardFile,
  modifiedFiles,
  locale = 'en',
}: ChangesContextMenuParams) {
  const [ctxMenu, setCtxMenu] = useState<ChangesContextMenuState | null>(null)
  const [actionTarget, setActionTarget] = useState<ChangeActionTarget | null>(null)
  const [menuController] = useState(() => createMenuController<ChangesContextMenuState>())

  const resolveActionTarget = useCallback((entry: VaultEntry) => {
    return resolveChangeActionTarget(entry, modifiedFiles)
  }, [modifiedFiles])

  const openContextMenuForEntry = useCallback((entry: VaultEntry, point: { x: number; y: number }) => {
    if (!isChangesView || !onDiscardFile) return
    const anchor = toMenuAnchor(point)
    const next = { ...anchor, entry }
    setCtxMenu(next)
    void menuController.open({ payload: next, anchor })
  }, [isChangesView, onDiscardFile, menuController])

  const handleNoteContextMenu = useCallback((entry: VaultEntry, event: ReactMouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    openContextMenuForEntry(entry, { x: event.clientX, y: event.clientY })
  }, [openContextMenuForEntry])

  const handleChangeConfirm = useChangeConfirmHandler(actionTarget, onDiscardFile, setActionTarget)
  const menuActionTarget = activeMenuActionTarget(ctxMenu, resolveActionTarget)
  const selectMenuAction = useMenuActionSelection(menuController, resolveActionTarget, setActionTarget, ctxMenu)

  const contextMenuNode = (
    <ChangesContextMenuNode
      controller={menuController}
      ctxMenu={ctxMenu}
      actionTarget={menuActionTarget}
      locale={locale}
      onSelect={selectMenuAction}
      onDismiss={() => setCtxMenu(null)}
    />
  )

  const dialogNode = (
    <ChangeConfirmDialog
      actionTarget={actionTarget}
      locale={locale}
      onCancel={() => setActionTarget(null)}
      onConfirm={handleChangeConfirm}
    />
  )

  return {
    handleNoteContextMenu,
    openContextMenuForEntry,
    contextMenuNode,
    dialogNode,
  }
}
