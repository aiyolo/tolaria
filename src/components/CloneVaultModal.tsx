import { type ChangeEvent, type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { FolderOpen, GitBranch, X } from '@phosphor-icons/react'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { pickFolder } from '@/utils/vault-dialog'
import {
  basenameFromVaultPath,
  isVaultLikePath,
  normalizeVaultPath,
  suggestVaultPath,
} from '@/utils/vaultPath'
import { useMacosDismissableEscapeSurfaceRef } from '@/utils/macosDismissableEscapeSurface'
import { isTauri, mockInvoke } from '../mock-tauri'

type CloneStatus = 'idle' | 'cloning' | 'error'
type CloneAttemptResult =
  | { ok: true; path: string }
  | { ok: false; errorMessage: string }
type CloneRequest = Record<string, unknown> & {
  url: string
  localPath: string
}

interface CloneVaultModalProps {
  open: boolean
  onClose: () => void
  onVaultCloned: (path: string, label: string) => void
  defaultVaultPath?: string
}

interface CloneVaultFormState {
  repoUrl: string
  localPath: string
  cloneStatus: CloneStatus
  cloneError: string | null
  isCloning: boolean
  isCloneDisabled: boolean
  handleClose: () => void
  handleRepoUrlChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleLocalPathChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleBrowse: () => Promise<void>
  handleClone: () => Promise<void>
}

interface CloneVaultInputsProps {
  repoUrl: string
  localPath: string
  isCloning: boolean
  handleRepoUrlChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleLocalPathChange: (event: ChangeEvent<HTMLInputElement>) => void
  handleBrowse: () => Promise<void>
}

function tauriCall<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  return isTauri() ? invoke<T>(cmd, args) : mockInvoke<T>(cmd, args)
}

function resolvedClonePath(returned: string, requested: string): string {
  const value = returned.trim().replace(/^Cloned to /, '')
  return isVaultLikePath(value) ? normalizeVaultPath(value) : requested
}

function shouldSyncSuggestedPath(localPath: string, pathDirty: boolean, previousSuggestedPath: string): boolean {
  return !pathDirty || !localPath.trim() || localPath === previousSuggestedPath
}

async function attemptClone(request: CloneRequest): Promise<CloneAttemptResult> {
  try {
    const path = await tauriCall<string>('clone_git_repo', request)
    return { ok: true, path: resolvedClonePath(path, request.localPath) }
  } catch (error) {
    return { ok: false, errorMessage: `Clone failed: ${String(error)}` }
  }
}

function useCloneVaultForm(
  onClose: () => void,
  onVaultCloned: (path: string, label: string) => void,
  defaultVaultPath?: string,
): CloneVaultFormState {
  const [repoUrl, setRepoUrl] = useState('')
  const [localPath, setLocalPath] = useState('')
  const [pathDirty, setPathDirty] = useState(false)
  const [cloneStatus, setCloneStatus] = useState<CloneStatus>('idle')
  const [cloneError, setCloneError] = useState<string | null>(null)
  const cloneInFlightRef = useRef(false)
  const closeNotifiedRef = useRef(false)
  const previousSuggestedPathRef = useRef('')

  useEffect(() => {
    closeNotifiedRef.current = false
  }, [])

  const resetState = useCallback(() => {
    setRepoUrl('')
    setLocalPath('')
    setPathDirty(false)
    setCloneStatus('idle')
    setCloneError(null)
    previousSuggestedPathRef.current = ''
  }, [])

  const handleClose = useCallback(() => {
    if (cloneInFlightRef.current || closeNotifiedRef.current) return
    closeNotifiedRef.current = true
    resetState()
    onClose()
  }, [onClose, resetState])

  const handleRepoUrlChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setRepoUrl(value)
    setCloneError(null)

    const nextSuggestedPath = suggestVaultPath(value, defaultVaultPath)
    const previousSuggestedPath = previousSuggestedPathRef.current

    if (shouldSyncSuggestedPath(localPath, pathDirty, previousSuggestedPath)) {
      setLocalPath(nextSuggestedPath)
    }

    previousSuggestedPathRef.current = nextSuggestedPath
  }, [defaultVaultPath, localPath, pathDirty])

  const handleLocalPathChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setPathDirty(true)
    setLocalPath(event.target.value)
    setCloneError(null)
  }, [])

  const handleBrowse = useCallback(async () => {
    const picked = await pickFolder('Select clone destination')
    if (!picked) return
    const repoName = repoUrl.trim().split(/[/:]/).filter(Boolean).pop()?.replace(/\.git$/i, '') ?? ''
    const nextPath = basenameFromVaultPath(picked) === repoName ? picked : joinPickedPath(picked, repoName)
    setPathDirty(true)
    setLocalPath(nextPath)
    setCloneError(null)
  }, [repoUrl])

  const handleClone = useCallback(async () => {
    const trimmedUrl = repoUrl.trim()
    const trimmedPath = localPath.trim()
    const request = { url: trimmedUrl, localPath: trimmedPath }
    if (!request.url || !request.localPath || cloneInFlightRef.current) return

    cloneInFlightRef.current = true
    setCloneStatus('cloning')
    setCloneError(null)
    const result = await attemptClone(request)
    cloneInFlightRef.current = false

    if (result.ok) {
      onVaultCloned(result.path, basenameFromVaultPath(result.path, 'Vault'))
      handleClose()
      return
    }

    setCloneStatus('error')
    setCloneError(result.errorMessage)
  }, [handleClose, localPath, onVaultCloned, repoUrl])

  const isCloning = cloneStatus === 'cloning'

  return {
    repoUrl,
    localPath,
    cloneStatus,
    cloneError,
    isCloning,
    isCloneDisabled: !repoUrl.trim() || !localPath.trim() || isCloning,
    handleClose,
    handleRepoUrlChange,
    handleLocalPathChange,
    handleBrowse,
    handleClone,
  }
}

function joinPickedPath(parent: string, name: string): string {
  if (!name) return parent
  const trimmed = parent.replace(/[\\/]+$/, '')
  const separator = trimmed.includes('\\') && !trimmed.includes('/') ? '\\' : '/'
  return `${trimmed}${separator}${name}`
}

function CloneVaultInputs(options: CloneVaultInputsProps) {
  const { repoUrl, localPath, isCloning, handleRepoUrlChange, handleLocalPathChange, handleBrowse } = options
  return (
    <div className="grid gap-4">
      <Field name="repository-url" className="gap-1.5">
        <FieldLabel className="text-xs font-medium text-foreground">Repository URL</FieldLabel>
        <Input
          id="clone-repo-url"
          autoFocus
          placeholder="git@host:owner/repo.git or https://host/owner/repo.git"
          value={repoUrl}
          disabled={isCloning}
          onChange={handleRepoUrlChange}
          data-testid="clone-repo-url"
        />
        <FieldDescription className="text-[11px] leading-4 text-muted-foreground">
          Use an SSH or HTTPS remote URL. System git credentials are reused.
        </FieldDescription>
      </Field>

      <Field name="clone-path" className="gap-1.5">
        <FieldLabel className="text-xs font-medium text-foreground">Clone to</FieldLabel>
        <div className="flex items-center gap-2">
          <Input
            id="clone-vault-path"
            className="min-w-0 flex-1 font-mono text-xs"
            placeholder="C:\\Users\\me\\Vaults\\my-vault"
            value={localPath}
            disabled={isCloning}
            onChange={handleLocalPathChange}
            data-testid="clone-vault-path"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Browse folder"
            title="Browse folder"
            disabled={isCloning}
            onClick={() => void handleBrowse()}
            data-testid="clone-vault-browse"
          >
            <FolderOpen size={16} />
          </Button>
        </div>
        <FieldDescription className="text-[11px] leading-4 text-muted-foreground">
          The repository is cloned into this local folder and opened as a vault.
        </FieldDescription>
      </Field>
    </div>
  )
}

function CloneVaultForm(form: CloneVaultFormState) {
  const { handleClone } = form
  const handleSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleClone()
  }, [handleClone])

  return (
    <form className="flex flex-col gap-4 px-6 py-5" onSubmit={handleSubmit} data-testid="clone-vault-form" aria-busy={form.isCloning}>
      <CloneVaultInputs {...form} />
      <div className="px-3 py-2 text-[11px] leading-4 text-muted-foreground">
        {form.isCloning
          ? 'Cloning repository… Tolaria will open the vault when git finishes.'
          : 'SSH keys, the git credential manager, `gh auth`, and other system git auth methods all work.'}
      </div>
      {form.cloneError && (
        <p role="alert" className="text-xs text-destructive" data-testid="clone-vault-error">{form.cloneError}</p>
      )}
      <div className="flex items-center justify-end gap-2 pt-4">
        <DialogClose
          disabled={form.isCloning}
          className={buttonVariants({ variant: 'outline' })}
          data-testid="clone-vault-cancel"
        >
          Cancel
        </DialogClose>
        <Button type="submit" disabled={form.isCloneDisabled} data-testid="clone-vault-submit">
          {form.cloneStatus === 'cloning' ? 'Cloning...' : 'Clone & Open'}
        </Button>
      </div>
    </form>
  )
}

export function CloneVaultModal({ open, onClose, onVaultCloned, defaultVaultPath }: CloneVaultModalProps) {
  const form = useCloneVaultForm(onClose, onVaultCloned, defaultVaultPath)
  const { handleClose, isCloning, cloneError } = form
  const contentRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>()

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) handleClose() }}>
      <DialogBackdrop className="bg-black/45 backdrop-blur-[2px]" />
      <DialogContent
        ref={contentRef}
        aria-describedby="clone-vault-description"
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-0 overflow-hidden rounded-2xl border border-border/70 bg-[var(--surface-dialog)] p-0 shadow-2xl outline-none sm:max-w-[560px]',
        )}
        data-testid="clone-vault-modal"
      >
        <div className="flex items-start gap-3 px-6 py-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-blue-light)] text-[var(--accent-blue)]">
            <GitBranch size={20} weight="duotone" />
          </div>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-base leading-6 font-semibold">Clone Git Repo</DialogTitle>
            <DialogDescription id="clone-vault-description" className="mt-1 text-xs leading-5 text-muted-foreground sr-only">
              Clone any remote repository into a local vault folder. Tolaria uses your existing system git
              configuration for authentication.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close clone dialog"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            disabled={isCloning}
          >
            <X size={16} />
          </DialogClose>
        </div>

        <CloneVaultForm {...form} />
        <span hidden aria-live="polite">{cloneError ?? ''}</span>
      </DialogContent>
    </Dialog>
  )
}
