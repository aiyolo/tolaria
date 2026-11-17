import { useEffect } from 'react'
import { X } from '@phosphor-icons/react'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { cn } from '@/lib/utils'
import { useMacosDismissableEscapeSurfaceRef } from '@/utils/macosDismissableEscapeSurface'
import { useSharing } from '../../hooks/useSharing'
import { translate, type AppLocale } from '../../lib/i18n'
import { refreshSharing } from '../../lib/sharing/sharingStore'
import { SharePeopleList } from './SharePeopleList'
import { sharesFor } from './shareView'
import { ShareInviteForm } from './ShareInviteForm'
import { useShareInvite } from './useShareInvite'

interface ShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  vaultId: string
  /** The note the dialog was opened on; null shares the vault. */
  notePath: string | null
  locale: AppLocale
}

function ShareDialogBody({ vaultId, notePath, locale }: Omit<ShareDialogProps, 'open' | 'onOpenChange'>) {
  const sharing = useSharing()
  const form = useShareInvite({ vaultId, notePath, locale })
  const listedFor = form.scope === 'note' ? notePath : null
  return (
    <>
      <ShareInviteForm form={form} canShareNote={notePath !== null} locale={locale} />
      <SharePeopleList vaultId={vaultId} shares={sharesFor(sharing.outgoing, listedFor)} locale={locale} />
    </>
  )
}

/** Invite people to a note or the vault, change their role, or take it away (TOL-237). */
export function ShareDialog({ open, onOpenChange, vaultId, notePath, locale }: ShareDialogProps) {
  const surfaceRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>()
  useEffect(() => {
    if (open) void refreshSharing()
  }, [open])
  const description = notePath ? 'sharing.dialog.descriptionNote' : 'sharing.dialog.descriptionVault'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogContent
        ref={surfaceRef}
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-md',
          'max-h-[calc(100dvh-2rem)] overflow-y-auto',
        )}
        data-testid="share-dialog"
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <DialogTitle className="text-lg leading-none font-semibold">{translate(locale, 'sharing.dialog.title')}</DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">{translate(locale, description)}</DialogDescription>
        </div>
        {open && <ShareDialogBody vaultId={vaultId} notePath={notePath} locale={locale} />}
        <DialogClose
          aria-label="Close"
          className="ring-offset-background focus:ring-ring absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none"
        >
          <X aria-hidden="true" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
