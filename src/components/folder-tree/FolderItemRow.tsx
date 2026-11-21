import { CaretRight, DotsThree, Folder, FolderOpen, PencilSimple } from '@phosphor-icons/react'
import { type DragEventHandler, type MouseEventHandler, type MouseEvent as ReactMouseEvent, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { FolderNode } from '../../types'
import { translate, type AppLocale } from '../../lib/i18n'
import { readDraggedNotePath } from '../../utils/noteDragDrop'
import { useFolderRowInteractions } from './useFolderRowInteractions'

interface FolderItemRowProps {
  contentInset: number
  depthIndent: number
  hasNotes?: boolean
  isExpanded: boolean
  isSelected: boolean
  node: FolderNode
  onOpenMenu: (node: FolderNode, event: ReactMouseEvent<HTMLElement>) => void
  onOpenMenuAtElement: (node: FolderNode, element: HTMLElement) => void
  onSelect: () => void
  onStartRenameFolder?: (folderPath: string) => void
  onToggle: () => void
  canOpenMenu?: boolean
  onCanDropNote?: (notePath: string, folderPath: string) => boolean
  onMoveNoteToFolder?: (notePath: string, folderPath: string) => Promise<unknown> | unknown
  locale?: AppLocale
}

function useFolderNoteDropHandlers({
  node,
  onCanDropNote,
  onMoveNoteToFolder,
}: Pick<FolderItemRowProps, 'node' | 'onCanDropNote' | 'onMoveNoteToFolder'>) {
  const canMoveDraggedNote = useCallback(
    (dataTransfer: DataTransfer | null) => {
      const notePath = readDraggedNotePath(dataTransfer)
      return notePath && onCanDropNote?.(notePath, node.path) ? notePath : null
    },
    [node.path, onCanDropNote],
  )

  const onDragOver: DragEventHandler<HTMLButtonElement> = useCallback(
    (event) => {
      if (!canMoveDraggedNote(event.dataTransfer)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    },
    [canMoveDraggedNote],
  )

  const onDrop: DragEventHandler<HTMLButtonElement> = useCallback(
    (event) => {
      const notePath = canMoveDraggedNote(event.dataTransfer)
      if (!notePath) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      void onMoveNoteToFolder?.(notePath, node.path)
    },
    [canMoveDraggedNote, node.path, onMoveNoteToFolder],
  )

  return { onDragOver, onDrop }
}

export function FolderItemRow(options: FolderItemRowProps) {
  const {
    contentInset,
    depthIndent,
    hasNotes,
    isExpanded,
    isSelected,
    node,
    onOpenMenu,
    onOpenMenuAtElement,
    onSelect,
    onStartRenameFolder,
    onToggle,
    canOpenMenu = true,
    onCanDropNote,
    onMoveNoteToFolder,
    locale = 'en',
  } = options
  const hasChildren = node.children.length > 0 || Boolean(hasNotes)
  const { handleRenameDoubleClick, handleSelectClick } = useFolderRowInteractions({
    hasChildren,
    onRenameFolder: onStartRenameFolder ? () => onStartRenameFolder(node.path) : undefined,
    onSelect,
    onToggle,
  })
  const noteDropHandlers = useFolderNoteDropHandlers({
    node,
    onCanDropNote,
    onMoveNoteToFolder,
  })

  return (
    <div
      className={cn(
        'group relative flex h-7 items-center gap-0.5 rounded-[2px] transition-colors',
        isSelected ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted/60',
      )}
      style={{ paddingLeft: depthIndent }}
      data-selected={isSelected}
    >
      {hasChildren ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={translate(locale, isExpanded ? 'sidebar.folder.collapse' : 'sidebar.folder.expand', { name: node.name })}
          aria-expanded={isExpanded}
          data-testid={`folder-disclosure:${node.path}`}
          className="h-6 w-6 shrink-0 rounded-[2px] p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
          onClick={(event) => {
            event.stopPropagation()
            onToggle()
          }}
        >
          <CaretRight
            size={12}
            weight="bold"
            className={cn('size-3 shrink-0 transition-transform', isExpanded && 'rotate-90')}
          />
        </Button>
      ) : (
        <span aria-hidden="true" className="h-6 w-6 shrink-0" />
      )}
      <FolderSelectButton
        contentInset={contentInset}
        isExpanded={isExpanded}
        isSelected={isSelected}
        node={node}
        onClick={handleSelectClick}
        onContextMenu={(event) => {
          if (!canOpenMenu) {
            event.preventDefault()
            return
          }
          onSelect()
          onOpenMenu(node, event)
        }}
        onDoubleClick={handleRenameDoubleClick}
        onDragOver={noteDropHandlers.onDragOver}
        onDrop={noteDropHandlers.onDrop}
      />
      <div className="flex shrink-0 items-center gap-0.5 pr-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100">
        {onStartRenameFolder && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={translate(locale, 'sidebar.action.renameFolder')}
            data-testid={`rename-folder-btn:${node.path}`}
            className="h-6 w-6 rounded-[2px] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:opacity-100"
            onClick={(event) => {
              event.stopPropagation()
              onStartRenameFolder(node.path)
            }}
          >
            <PencilSimple size={13} className="size-[13px]" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={translate(locale, 'editor.toolbar.moreActions')}
          data-testid={`folder-more-btn:${node.path}`}
          className="h-6 w-6 rounded-[2px] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:opacity-100"
          onClick={(event) => {
            event.stopPropagation()
            onOpenMenuAtElement(node, event.currentTarget)
          }}
        >
          <DotsThree size={15} weight="bold" className="size-[15px]" />
        </Button>
      </div>
    </div>
  )
}

function FolderSelectButton(options: {
  contentInset: number
  isExpanded: boolean
  isSelected: boolean
  node: FolderNode
  onClick: (clickDetail: number) => void
  onContextMenu: MouseEventHandler<HTMLButtonElement>
  onDoubleClick: () => void
  onDragOver: DragEventHandler<HTMLButtonElement>
  onDrop: DragEventHandler<HTMLButtonElement>
}) {
  const {
    contentInset,
    isExpanded,
    isSelected,
    node,
    onClick,
    onContextMenu,
    onDoubleClick,
    onDragOver,
    onDrop,
  } = options
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        'h-7 min-w-0 flex-1 justify-start gap-1.5 rounded-[2px] text-left text-[13px] font-medium hover:bg-transparent',
        isSelected ? 'bg-muted text-foreground hover:bg-muted hover:text-foreground' : 'text-foreground hover:text-foreground',
        'data-[note-drop-state=valid]:!bg-[var(--muted)] data-[note-drop-state=valid]:ring-1 data-[note-drop-state=valid]:ring-[var(--border-strong)]',
      )}
      style={{
        paddingTop: 0,
        paddingBottom: 0,
        paddingLeft: contentInset,
        paddingRight: 4,
      }}
      title={node.path || node.name}
      aria-expanded={isExpanded}
      onClick={(event) => onClick(event.detail)}
      onContextMenu={onContextMenu}
      onDoubleClick={onDoubleClick}
      onDragOver={onDragOver}
      onDrop={onDrop}
      data-testid={`folder-row:${node.path}`}
      data-selected={isSelected}
      data-note-drop-folder={node.path}
    >
      {isExpanded ? (
        <FolderOpen size={16} className="size-4 shrink-0" />
      ) : (
        <Folder size={16} className="size-4 shrink-0" />
      )}
      <span className="truncate">{node.name}</span>
    </Button>
  )
}
