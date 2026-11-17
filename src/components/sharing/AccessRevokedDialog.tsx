import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Button } from '@/components/ui/button'
import { translate, type AppLocale } from '../../lib/i18n'
import { cn } from '@/lib/utils'

interface AccessRevokedDialogProps {
  open: boolean
  onShowSharedWithMe: () => void
  locale: AppLocale
}

/**
 * The owner took the share away while it was open (TOL-237). The page stops reconnecting and
 * says so; it cannot be dismissed into a vault it no longer shows.
 */
export function AccessRevokedDialog({ open, onShowSharedWithMe, locale }: AccessRevokedDialogProps) {
  return (
    <Dialog open={open} dismissible={false}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogContent
        data-testid="access-revoked-dialog"
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-sm',
        )}
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <DialogTitle className="text-lg leading-none font-semibold">{translate(locale, 'sharing.revoked.title')}</DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">{translate(locale, 'sharing.revoked.description')}</DialogDescription>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onShowSharedWithMe} data-testid="access-revoked-shared-with-me">
            {translate(locale, 'sharing.sharedWithMe.title')}
          </Button>
          <Button type="button" onClick={() => window.location.assign('/')} data-testid="access-revoked-home">
            {translate(locale, 'sharing.sharedWithMe.myVault')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
