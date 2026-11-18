import { memo, useCallback, useEffect, useRef } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Trash } from '@phosphor-icons/react'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { translate } from '@/lib/i18n'
import { useAppLocale } from '@/hooks/useAppPreferences'

interface ConfirmDeleteDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

type ConfirmShortcutEvent = Pick<
  KeyboardEvent,
  'key' | 'defaultPrevented' | 'repeat' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'
> & {
  isComposing?: boolean
  nativeEvent?: Pick<KeyboardEvent, 'isComposing'>
}

function isComposingEvent(event: ConfirmShortcutEvent) {
  return event.isComposing || event.nativeEvent?.isComposing === true
}

function isConfirmShortcut(event: ConfirmShortcutEvent) {
  return (
    event.key === 'Enter'
    && !event.defaultPrevented
    && !event.repeat
    && !event.metaKey
    && !event.ctrlKey
    && !event.altKey
    && !event.shiftKey
    && !isComposingEvent(event)
  )
}

export const ConfirmDeleteDialog = memo(function ConfirmDeleteDialog({ open, title, message, confirmLabel, onConfirm, onCancel }: ConfirmDeleteDialogProps) {
  const locale = useAppLocale()
  const resolvedConfirmLabel = confirmLabel ?? translate(locale, 'noteList.bulk.delete')
  const cancelLabel = translate(locale, 'common.cancel')
  const confirmingRef = useRef(false)
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    confirmingRef.current = false
  }, [open])

  const handleConfirm = useCallback(() => {
    if (confirmingRef.current) {
      return
    }

    confirmingRef.current = true
    onConfirm()
  }, [onConfirm])

  useEffect(() => {
    if (!open) {
      return
    }

    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (!isConfirmShortcut(event)) {
        return
      }

      event.preventDefault()
      handleConfirm()
    }

    window.addEventListener('keydown', handleWindowKeyDown, true)

    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown, true)
    }
  }, [handleConfirm, open])

  const handleKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!isConfirmShortcut(event)) {
      return
    }

    event.preventDefault()
    handleConfirm()
  }, [handleConfirm])

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (!nextOpen && details.returnValue !== 'confirm') onCancel()
      }}
    >
      <AlertDialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <AlertDialogContent
        data-testid="confirm-delete-dialog"
        initialFocus={() => confirmButtonRef.current}
        onKeyDown={handleKeyDown}
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-lg',
        )}
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <AlertDialogTitle className="flex items-center gap-2 text-lg leading-none font-semibold">
            <Trash size={18} className="text-destructive" />
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground text-sm">{message}</AlertDialogDescription>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogClose
            value="confirm"
            ref={confirmButtonRef}
            data-testid="confirm-delete-btn"
            data-confirm-delete-primary="true"
            data-agent-confirm={message}
            onClick={handleConfirm}
            className={buttonVariants({ variant: 'destructive' })}
          >
            {resolvedConfirmLabel}
          </AlertDialogClose>
          <AlertDialogClose
            data-confirm-delete-cancel="true"
            className={buttonVariants({ variant: 'outline' })}
          >
            {cancelLabel}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
})
