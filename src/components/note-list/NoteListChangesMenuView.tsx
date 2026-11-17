import {
  Menu,
  MenuContent,
  MenuItem,
  type MenuController,
} from '@ui-sdk/react/menu'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useMacosDismissableEscapeSurfaceRef } from '@/utils/macosDismissableEscapeSurface'
import { translate, type AppLocale } from '../../lib/i18n'
import type { ChangeActionTarget, ChangesContextMenuState } from './NoteListChangesMenu'

function changeActionLabel(locale: AppLocale, action: ChangeActionTarget['action']): string {
  return translate(locale, action === 'restore' ? 'noteList.changes.restoreNote' : 'noteList.changes.discardChanges')
}

function changeConfirmLabel(locale: AppLocale, action: ChangeActionTarget['action']): string {
  return translate(locale, action === 'restore' ? 'noteList.changes.restore' : 'noteList.changes.discard')
}

function changeDialogDescription(locale: AppLocale, target: ChangeActionTarget): string {
  const file = target.action === 'restore'
    ? target.entry.filename
    : target.entry.title
  const key = target.action === 'restore'
    ? 'noteList.changes.restoreDescription'
    : 'noteList.changes.discardDescription'
  return translate(locale, key, { file: file ?? translate(locale, 'noteList.changes.thisFile') })
}

export function ChangesContextMenuNode({
  ctxMenu,
  controller,
  actionTarget,
  locale,
  onSelect,
  onDismiss,
}: {
  ctxMenu: ChangesContextMenuState | null
  controller: MenuController<ChangesContextMenuState>
  actionTarget: ChangeActionTarget | null
  locale: AppLocale
  onSelect: () => void
  onDismiss: () => void
}) {
  const action = actionTarget?.action ?? 'discard'

  return (
    <Menu
      controller={controller}
      onAction={onSelect}
      onOpenChange={(open) => { if (!open) onDismiss() }}
    >
      <MenuContent
        collisionPadding={8}
        finalFocus="none"
        keepMounted
        className="z-[12000] min-w-[180px] rounded-md border bg-popover p-1 shadow-md"
        data-testid="changes-context-menu"
        data-anchor-x={ctxMenu?.x}
        data-anchor-y={ctxMenu?.y}
      >
        <MenuItem
          value={action}
          className="flex h-auto w-full cursor-default items-center justify-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-destructive transition-colors hover:bg-accent hover:text-accent-foreground"
          data-testid={action === 'restore' ? 'restore-note-button' : 'discard-changes-button'}
        >
          {changeActionLabel(locale, action)}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

export function ChangeConfirmDialog({
  actionTarget,
  locale,
  onCancel,
  onConfirm,
}: {
  actionTarget: ChangeActionTarget | null
  locale: AppLocale
  onCancel: () => void
  onConfirm: () => void
}) {
  const surfaceRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>()
  const destructive = actionTarget?.action === 'discard'
  return (
    <Dialog open={!!actionTarget} onOpenChange={(open) => { if (!open) onCancel() }}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogContent
        ref={surfaceRef}
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-lg',
        )}
        data-testid={actionTarget?.action === 'restore' ? 'restore-confirm-dialog' : 'discard-confirm-dialog'}
      >
        {actionTarget && (
          <>
            <div className="flex flex-col gap-2 text-center sm:text-left">
              <DialogTitle className="text-lg leading-none font-semibold">{changeActionLabel(locale, actionTarget.action)}</DialogTitle>
              <DialogDescription className="text-muted-foreground text-sm">{changeDialogDescription(locale, actionTarget)}</DialogDescription>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <DialogClose className={buttonVariants({ variant: 'outline' })}>{translate(locale, 'noteList.changes.cancel')}</DialogClose>
              <Button
                variant={actionTarget.action === 'restore' ? 'default' : 'destructive'}
                onClick={onConfirm}
                data-testid={actionTarget.action === 'restore' ? 'restore-confirm-button' : 'discard-confirm-button'}
                data-agent-confirm={destructive ? changeDialogDescription(locale, actionTarget) : undefined}
              >
                {changeConfirmLabel(locale, actionTarget.action)}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
