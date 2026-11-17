import { useEffect, useRef, useState } from 'react'
import { Sparkle } from '@phosphor-icons/react'
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Textarea } from '@ui-sdk/react/textarea'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { nativeTextAssistanceDisabledProps } from '@/lib/nativeTextAssistance'
import { cn } from '@/lib/utils'
import { formatShortcutDisplay } from '../hooks/appCommandCatalog'
import type { CommitMode } from '../hooks/useCommitFlow'
import { GitRepositorySelect } from './GitRepositorySelect'
import type { GitRepositoryOption } from '../utils/gitRepositories'
import { translate, type AppLocale } from '../lib/i18n'
import type { GitAuthorIdentity } from '../types'

type CommitDialogCopy = {
  title: string
  description: string
  actionLabel: string
  shortcutHint: string
}

const getDialogCopy = (commitMode: CommitMode): CommitDialogCopy => {
  const submitShortcut = formatShortcutDisplay({ display: '⌘↵' })

  if (commitMode === 'local') {
    return {
      title: 'Commit',
      description: 'This vault has no git remote configured. Tolaria will create a local commit only.',
      actionLabel: 'Commit',
      shortcutHint: `${submitShortcut} to commit locally`,
    }
  }

  return {
    title: 'Commit & Push',
    description: 'Review changed files and enter a commit message before committing and pushing.',
    actionLabel: 'Commit & Push',
    shortcutHint: `${submitShortcut} to commit`,
  }
}

const changedFilesLabel = (modifiedCount: number): string =>
  `${modifiedCount} file${modifiedCount !== 1 ? 's' : ''} changed`

const isSubmitShortcut = (event: React.KeyboardEvent): boolean =>
  event.key === 'Enter' && (event.metaKey || event.ctrlKey)

const isCloseShortcut = (event: React.KeyboardEvent): boolean => event.key === 'Escape'

const formatAuthorIdentity = (identity: GitAuthorIdentity): string => `${identity.name} <${identity.email}>`

const formatOptionalAuthorIdentity = (identity: GitAuthorIdentity | null): string =>
  identity ? formatAuthorIdentity(identity) : ''

const generationButtonDisabled = ({
  isGenerating,
  modifiedCount,
  onGenerateMessage,
}: {
  isGenerating: boolean
  modifiedCount: number
  onGenerateMessage?: () => Promise<string> | string
}): boolean => !onGenerateMessage || isGenerating || modifiedCount === 0

const authorWarningText = (identity: GitAuthorIdentity, locale: AppLocale): string | null => {
  if (identity.warning === 'local_overrides_global') {
    return translate(locale, 'git.author.warning.localOverridesGlobal')
  }

  return null
}

const CommitAuthorIdentity = ({ identity, locale }: { identity: GitAuthorIdentity | null; locale: AppLocale }) => {
  const hidden = identity === null
  const warningText = identity ? authorWarningText(identity, locale) : null

  return (
    <div className="space-y-1 text-xs" data-testid="commit-author-identity" hidden={hidden} aria-hidden={hidden}>
      <div className="flex items-center justify-between gap-3">
        <span className="shrink-0 font-medium text-muted-foreground">{translate(locale, 'git.author.label')}</span>
        <span className="min-w-0 truncate text-right font-mono text-[11px]">{formatOptionalAuthorIdentity(identity)}</span>
      </div>
      {warningText && <p className="text-[11px] leading-4 text-amber-700 dark:text-amber-300">{warningText}</p>}
    </div>
  )
}

function useGeneratedCommitMessage({
  generatedMessage,
  generatedMessageKey,
  inputRef,
  open,
  setMessage,
}: {
  generatedMessage?: string
  generatedMessageKey: number
  inputRef: React.RefObject<HTMLTextAreaElement | null>
  open: boolean
  setMessage: (message: string) => void
}) {
  useEffect(() => {
    if (!open || generatedMessageKey === 0 || !generatedMessage) return
    setMessage(generatedMessage)
    inputRef.current?.focus()
  }, [generatedMessage, generatedMessageKey, inputRef, open, setMessage])
}

function CommitMessageGenerateButton({
  isGeneratingMessage,
  locale,
  modifiedCount,
  onGenerateMessage,
  onGeneratedMessage,
}: {
  isGeneratingMessage: boolean
  locale: AppLocale
  modifiedCount: number
  onGenerateMessage?: () => Promise<string> | string
  onGeneratedMessage: (message: string) => void
}) {
  const handleGenerateMessage = async () => {
    const generated = await onGenerateMessage?.()
    if (generated) onGeneratedMessage(generated)
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        void handleGenerateMessage()
      }}
      disabled={generationButtonDisabled({
        isGenerating: isGeneratingMessage,
        modifiedCount,
        onGenerateMessage,
      })}
      aria-label={translate(locale, 'git.commitMessage.generateFromDiff')}
      title={translate(locale, 'git.commitMessage.generateFromDiff')}
    >
      <Sparkle size={14} weight="fill" className="shrink-0" />
      {translate(locale, isGeneratingMessage ? 'git.commitMessage.generating' : 'git.commitMessage.generate')}
    </Button>
  )
}

function CommitDialogActions(
  options: CommitDialogCopy & {
    isGeneratingMessage: boolean
    locale: AppLocale
    message: string
    modifiedCount: number
    onClose: () => void
    onGenerateMessage?: () => Promise<string> | string
    onGeneratedMessage: (message: string) => void
    onSubmit: () => void
  },
) {
  const {
    actionLabel,
    isGeneratingMessage,
    locale,
    message,
    modifiedCount,
    onClose,
    onGenerateMessage,
    onGeneratedMessage,
    onSubmit,
    shortcutHint,
  } = options
  return (
    <div className="flex flex-row flex-wrap items-center justify-between gap-y-3 sm:justify-between">
      <span className="text-[11px] text-muted-foreground">{shortcutHint}</span>
      <div className="ml-auto flex gap-2">
        <CommitMessageGenerateButton
          isGeneratingMessage={isGeneratingMessage}
          locale={locale}
          modifiedCount={modifiedCount}
          onGenerateMessage={onGenerateMessage}
          onGeneratedMessage={onGeneratedMessage}
        />
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onSubmit} disabled={!message.trim()}>
          {actionLabel}
        </Button>
      </div>
    </div>
  )
}

interface CommitDialogProps {
  open: boolean
  modifiedCount: number
  authorIdentity?: GitAuthorIdentity | null
  commitMode?: CommitMode
  locale?: AppLocale
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  generatedMessage?: string
  generatedMessageKey?: number
  isGeneratingMessage?: boolean
  suggestedMessage?: string
  onGenerateMessage?: () => Promise<string> | string
  onRepositoryChange?: (path: string) => void
  onCommit: (message: string) => void
  onClose: () => void
}

interface CommitDialogViewOptions {
  actionLabel: string
  authorIdentity: GitAuthorIdentity | null
  copy: ReturnType<typeof getDialogCopy>
  inputRef: React.RefObject<HTMLTextAreaElement | null>
  isGeneratingMessage: boolean
  locale: AppLocale
  message: string
  modifiedCount: number
  onClose: () => void
  onGenerateMessage?: () => Promise<string> | string
  onGeneratedMessage: (generated: string) => void
  onKeyDown: (event: React.KeyboardEvent) => void
  onMessageChange: (message: string) => void
  onOpenChange: (open: boolean) => void
  onRepositoryChange?: (path: string) => void
  onSubmit: () => void
  open: boolean
  repositories: GitRepositoryOption[]
  selectedRepositoryPath: string
}

function CommitDialogView({ options }: { options: CommitDialogViewOptions }) {
  const { actionLabel, authorIdentity, copy, inputRef, isGeneratingMessage, locale, message, modifiedCount, onClose, onGenerateMessage, onGeneratedMessage, onKeyDown, onMessageChange, onOpenChange, onRepositoryChange, onSubmit, open, repositories, selectedRepositoryPath } = options
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogContent
        initialFocus={() => inputRef.current}
        className={cn(
          'fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] grid-cols-[minmax(0,1fr)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-[480px]',
        )}
      >
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg leading-none font-semibold">{copy.title}</DialogTitle>
            <Badge variant="secondary" className="text-xs">{changedFilesLabel(modifiedCount)}</Badge>
          </div>
          <DialogDescription className="text-muted-foreground text-sm">{copy.description}</DialogDescription>
        </div>
        {onRepositoryChange && selectedRepositoryPath && (
          <GitRepositorySelect label={translate(locale, 'git.repository.select')} repositories={repositories} selectedPath={selectedRepositoryPath} onChange={onRepositoryChange} testId="commit-repository-select" />
        )}
        <CommitAuthorIdentity identity={authorIdentity} locale={locale} />
        <Field>
          <FieldLabel className="sr-only">Commit message...</FieldLabel>
          <Textarea
            ref={inputRef}
            className={cn(
              'border-input placeholder:text-muted-foreground flex min-h-[84px] w-full resize-y rounded-md border bg-[var(--bg-input)] px-3 py-2.5 text-[13px] shadow-xs outline-none transition-[color,box-shadow]',
              'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
            )}
            {...nativeTextAssistanceDisabledProps}
            placeholder="Commit message..."
            value={message}
            onValueChange={onMessageChange}
            onKeyDown={onKeyDown}
            rows={3}
          />
        </Field>
        <CommitDialogActions {...copy} actionLabel={actionLabel} isGeneratingMessage={isGeneratingMessage} locale={locale} message={message} modifiedCount={modifiedCount} onClose={onClose} onGenerateMessage={onGenerateMessage} onGeneratedMessage={onGeneratedMessage} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  )
}

function createCommitDialogHandlers(options: {
  message: string
  onClose: () => void
  onCommit: (message: string) => void
}) {
  const handleSubmit = () => {
    const trimmed = options.message.trim()
    if (trimmed) options.onCommit(trimmed)
  }
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (isSubmitShortcut(event)) {
      event.preventDefault()
      handleSubmit()
      return
    }
    if (isCloseShortcut(event)) options.onClose()
  }
  return { handleKeyDown, handleSubmit }
}

export function CommitDialog(props: CommitDialogProps) {
  const {
    open,
    modifiedCount,
    authorIdentity = null,
    commitMode = 'push',
    locale = 'en',
    repositories = [],
    selectedRepositoryPath = '',
    generatedMessage,
    generatedMessageKey = 0,
    isGeneratingMessage = false,
    suggestedMessage,
    onGenerateMessage,
    onRepositoryChange,
    onCommit,
    onClose,
  } = props
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const suggestedMessageRef = useRef(suggestedMessage)
  const copy = getDialogCopy(commitMode)

  useEffect(() => {
    suggestedMessageRef.current = suggestedMessage
  }, [suggestedMessage])

  useEffect(() => {
    if (open) {
      setMessage(suggestedMessageRef.current ?? '') // eslint-disable-line react-hooks/set-state-in-effect -- reset on dialog open
    }
  }, [open])

  useGeneratedCommitMessage({
    generatedMessage,
    generatedMessageKey,
    inputRef,
    open,
    setMessage,
  })

  const { handleKeyDown, handleSubmit } = createCommitDialogHandlers({ message, onClose, onCommit })

  const handleGeneratedMessage = (generated: string) => {
    setMessage(generated)
    inputRef.current?.focus()
  }

  return <CommitDialogView options={{
    actionLabel: copy.actionLabel,
    authorIdentity,
    copy,
    inputRef,
    isGeneratingMessage,
    locale,
    message,
    modifiedCount,
    onClose,
    onGenerateMessage,
    onGeneratedMessage: handleGeneratedMessage,
    onKeyDown: handleKeyDown,
    onMessageChange: setMessage,
    onOpenChange: (isOpen) => { if (!isOpen) onClose() },
    onRepositoryChange,
    onSubmit: handleSubmit,
    open,
    repositories,
    selectedRepositoryPath,
  }} />
}
