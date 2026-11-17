import { GitBranch } from '@phosphor-icons/react'
import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface GitSetupDialogProps {
  open: boolean
  onInitGit: () => Promise<void>
  onDismiss: () => void
  onNeverForVault?: () => void
}

export function GitSetupDialog({ open, onInitGit, onDismiss, onNeverForVault }: GitSetupDialogProps) {
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async () => {
    setCreating(true)
    setError(null)
    try {
      await onInitGit()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setCreating(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      dismissible={!creating}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !creating) onDismiss()
      }}
    >
      <AlertDialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <AlertDialogContent
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-md',
        )}
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <div className="mb-1 flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <GitBranch size={18} />
          </div>
          <AlertDialogTitle className="text-lg leading-none font-semibold">Enable Git for this vault?</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground text-sm">
            You can keep using this vault without Git. History, sync, commits, and change views stay disabled until you initialize Git.
          </AlertDialogDescription>
        </div>
        {error && (
          <p className="m-0 rounded-md bg-destructive/10 px-3 py-2 text-[12px] text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onNeverForVault} disabled={creating}>
            Never for this vault
          </Button>
          <Button variant="outline" onClick={onDismiss} disabled={creating}>
            Not now
          </Button>
          <Button onClick={handleCreate} disabled={creating}>
            {creating ? 'Initializing…' : 'Initialize Git'}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
