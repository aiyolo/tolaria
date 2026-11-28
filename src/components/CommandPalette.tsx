import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
  createCommandController,
  type CommandValueChangeDetails,
} from '@ui-sdk/react/command'
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { cn } from '@/lib/utils'
import type { VaultEntry } from '../types'
import { fuzzyMatch } from '../utils/fuzzyMatch'
import { detectIntentionalMouseMovement, type MouseMovementSnapshot } from '../utils/mouseMovement'
import { queueAiPrompt, requestOpenAiChat } from '../utils/aiPromptBridge'
import type { NoteReference } from '../utils/ai-context'
import type { CommandAction, CommandGroup as CommandGroupId } from '../hooks/useCommandRegistry'
import { groupSortKey } from '../hooks/useCommandRegistry'
import { localizeCommandGroup } from '../hooks/commands/localizeCommands'
import { rememberFeedbackDialogOpener } from '../lib/feedbackDialogOpener'
import { createTranslator, type AppLocale } from '../lib/i18n'
import { formatDroppedPathList } from './inlineWikilinkDropText'
import { CommandPaletteAiMode } from './CommandPaletteAiMode'
import { useNativePathDrop } from './useNativePathDrop'

interface CommandPaletteProps {
  open: boolean
  commands: CommandAction[]
  entries?: VaultEntry[]
  claudeCodeReady?: boolean
  aiAgentReady?: boolean
  aiAgentLabel?: string
  aiModeEnabled?: boolean
  aiPromptTargetId?: string
  locale?: AppLocale
  onClose: () => void
}

interface ScoredCommand {
  command: CommandAction
  score: number
}

function focusPaletteTarget(target: HTMLInputElement | HTMLDivElement | null) {
  if (!target) return

  target.focus()

  if (!(target instanceof HTMLDivElement)) return

  const selection = window.getSelection()
  if (!selection) return

  const range = document.createRange()
  range.selectNodeContents(target)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

function matchCommand(query: string, command: CommandAction): ScoredCommand | null {
  const labelResult = fuzzyMatch(query, command.label)
  if (labelResult.match) return { command, score: labelResult.score }

  for (const keyword of command.keywords ?? []) {
    const keywordResult = fuzzyMatch(query, keyword)
    if (keywordResult.match) return { command, score: keywordResult.score - 1 }
  }

  const groupResult = fuzzyMatch(query, command.group)
  if (groupResult.match) return { command, score: groupResult.score - 2 }

  return null
}

function groupResults(
  commands: CommandAction[],
  byRelevance: boolean,
): { group: CommandGroupId; items: CommandAction[] }[] {
  const groupedCommands = new Map<CommandGroupId, CommandAction[]>()

  for (const command of commands) {
    const existing = groupedCommands.get(command.group)
    if (existing) {
      existing.push(command)
      continue
    }
    groupedCommands.set(command.group, [command])
  }

  const entries = Array.from(groupedCommands.entries())
  if (!byRelevance) {
    entries.sort((left, right) => groupSortKey(left[0]) - groupSortKey(right[0]))
  }

  return entries.map(([group, items]) => ({ group, items }))
}

function usePaletteResults(commands: CommandAction[], query: string) {
  const enabledCommands = useMemo(() => commands.filter((command) => command.enabled), [commands])

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return enabledCommands
    return enabledCommands
      .map((command) => matchCommand(query, command))
      .filter((result): result is ScoredCommand => result !== null)
      .sort((left, right) => right.score - left.score)
      .map((result) => result.command)
  }, [enabledCommands, query])

  const hasQuery = query.trim().length > 0
  const groups = useMemo(() => groupResults(filteredCommands, hasQuery), [filteredCommands, hasQuery])

  return {
    groups,
    flatList: groups.flatMap((group) => group.items),
  }
}

function rememberCommandOpener(command: CommandAction, target: HTMLInputElement | HTMLDivElement | null) {
  if (command.id !== 'open-contribute') return
  rememberFeedbackDialogOpener(target instanceof HTMLElement ? target : null)
}

function inputSelectionRange(input: HTMLInputElement, fallbackIndex: number) {
  const start = input.selectionStart ?? fallbackIndex
  const end = input.selectionEnd ?? start
  return {
    start: Math.max(0, start),
    end: Math.max(start, end),
  }
}

function CommandPaletteInput({
  inputRef,
  placeholder,
  onQueryChange,
  onEscape,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  placeholder: string
  onQueryChange: (value: string) => void
  onEscape: () => void
}) {
  const insertNativePathDrop = (paths: string[]) => {
    const droppedPathText = formatDroppedPathList(paths)
    const input = inputRef.current
    if (!droppedPathText || !input) return

    const { start, end } = inputSelectionRange(input, input.value.length)
    const nextValue = `${input.value.slice(0, start)}${droppedPathText}${input.value.slice(end)}`
    const nextCursor = start + droppedPathText.length

    onQueryChange(nextValue)
    window.requestAnimationFrame(() => {
      input.focus()
      input.setSelectionRange(nextCursor, nextCursor)
    })
  }

  useNativePathDrop({
    targetRef: inputRef,
    onPathDrop: insertNativePathDrop,
  })

  return (
    <CommandInput
      ref={inputRef}
      className="h-auto rounded-none border-0 bg-transparent px-4 py-3 text-[15px] text-foreground shadow-none transition-none outline-none placeholder:text-muted-foreground focus-visible:ring-0 md:text-[15px]"
      type="text"
      placeholder={placeholder}
      aria-label={placeholder}
      spellCheck={false}
      autoComplete="off"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onEscape()
      }}
    />
  )
}

function CommandPaletteResults({
  groups,
  listRef,
  emptyText,
  locale,
  onHover,
}: {
  groups: { group: CommandGroupId; items: CommandAction[] }[]
  listRef: React.RefObject<HTMLDivElement | null>
  emptyText: string
  locale: AppLocale
  onHover: (id: string, event: React.MouseEvent<HTMLDivElement>) => void
}) {
  return (
    <>
      <CommandEmpty className="px-4 py-6 text-center text-[13px] text-muted-foreground">
        {emptyText}
      </CommandEmpty>
      <CommandList ref={listRef} className="min-h-0 flex-1 overflow-y-auto py-2 pb-3">
        {groups.map(({ group, items }) => (
          <CommandGroup key={group}>
            <CommandGroupLabel className="px-4 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">
              {localizeCommandGroup(group, locale)}
            </CommandGroupLabel>
            {items.map((command) => (
              <CommandItem
                key={command.id}
                value={command.id}
                label={command.label}
                className={(state) => cn(
                  'mx-1 flex w-[calc(100%-0.5rem)] cursor-pointer items-center justify-between rounded-md border-0 bg-transparent px-3 py-1.5 text-left transition-colors',
                  state.highlighted ? 'bg-accent' : 'hover:bg-secondary',
                )}
                onMouseMove={(event) => onHover(command.id, event)}
              >
                <span className="text-sm text-foreground">{command.label}</span>
                {command.shortcut && (
                  <CommandShortcut className="text-[11px] text-muted-foreground">
                    {command.shortcut}
                  </CommandShortcut>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </>
  )
}

function CommandPaletteFooter({
  aiMode,
  aiAgentLabel = 'Claude Code',
  footerText,
}: {
  aiMode: boolean
  aiAgentLabel?: string
  footerText: {
    aiMode: string
    navigate: string
    select: string
    send: string
    close: string
  }
}) {
  return (
    <div className="sr-only">
      <span>{aiMode ? footerText.aiMode.replace('{agent}', aiAgentLabel) : footerText.navigate}</span>
      <span>{aiMode ? footerText.send : footerText.select}</span>
      <span>{footerText.close}</span>
    </div>
  )
}

export function CommandPalette({ open, ...props }: CommandPaletteProps) {
  if (!open) return null
  return <OpenCommandPalette {...props} />
}

function OpenCommandPalette(options: Omit<CommandPaletteProps, 'open'>) {
  const {
    commands,
    entries = [],
    claudeCodeReady = true,
    aiAgentReady,
    aiAgentLabel = 'Claude Code',
    aiModeEnabled = true,
    aiPromptTargetId,
    locale = 'en',
    onClose,
  } = options
  const [query, setQuery] = useState('')
  const [aiValue, setAiValue] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const aiInputRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const lastMouseMoveRef = useRef<MouseMovementSnapshot | null>(null)
  const closeRequestedRef = useRef(false)
  const finalFocusRef = useRef<HTMLElement | null>(
    typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null,
  )
  const controller = useMemo(() => createCommandController(), [])
  const aiMode = aiModeEnabled && aiValue.startsWith(' ')
  const resolvedAiAgentReady = aiAgentReady ?? claudeCodeReady
  const { groups, flatList } = usePaletteResults(commands, query)
  const highlightedId = flatList[selectedIndex]?.id ?? null
  const commandsById = useMemo(() => new Map(commands.map((command) => [command.id, command])), [commands])
  const t = createTranslator(locale)
  const placeholder = t('command.palettePlaceholder')
  const footerText = {
    aiMode: t('command.aiMode', { agent: '{agent}' }),
    navigate: t('command.footerNavigate'),
    select: t('command.footerSelect'),
    send: t('command.footerSend'),
    close: t('command.footerClose'),
  }

  const requestClose = useCallback(() => {
    if (closeRequestedRef.current) return
    closeRequestedRef.current = true
    onClose()
  }, [onClose])

  useLayoutEffect(() => {
    const target = aiMode ? aiInputRef.current : inputRef.current
    if (!target) return

    focusPaletteTarget(target)
    if (document.activeElement === target) return

    const focusRetry = window.requestAnimationFrame(() => {
      focusPaletteTarget(target)
    })
    return () => window.cancelAnimationFrame(focusRetry)
  }, [aiMode])

  useEffect(() => {
    void selectedIndex
    if (aiMode || !listRef.current) return
    const selectedHTMLElement = listRef.current.querySelector('[data-highlighted="true"]') as HTMLElement | null
    selectedHTMLElement?.scrollIntoView({ block: 'nearest' })
  }, [aiMode, selectedIndex])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        requestClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [requestClose])

  const handleQueryChange = (nextQuery: string) => {
    setSelectedIndex(0)
    if (aiModeEnabled && nextQuery.startsWith(' ')) {
      setAiValue(nextQuery)
      setQuery('')
      return
    }

    setQuery(nextQuery)
  }

  const handleAiValueChange = (nextValue: string) => {
    setSelectedIndex(0)
    if (nextValue.startsWith(' ')) {
      setAiValue(nextValue)
      return
    }

    setAiValue('')
    setQuery(nextValue)
  }

  const handleHover = (id: string, event: React.MouseEvent<HTMLDivElement>) => {
    const decision = detectIntentionalMouseMovement(event.nativeEvent, lastMouseMoveRef.current)
    lastMouseMoveRef.current = decision.snapshot
    if (!decision.moved) return
    const index = flatList.findIndex((command) => command.id === id)
    if (index >= 0) setSelectedIndex(index)
  }

  const handleValueChange = (nextValue: string | null, details: CommandValueChangeDetails) => {
    if (details.reason === 'item-hover' || !nextValue) return
    const index = flatList.findIndex((command) => command.id === nextValue)
    if (index >= 0) setSelectedIndex(index)
  }

  const handleAction = (value: string) => {
    const command = commandsById.get(value)
    if (!command) return
    rememberCommandOpener(command, inputRef.current)
    requestClose()
    command.execute()
  }

  const handleSubmitAiPrompt = (text: string, references: NoteReference[]) => {
    if (!text.trim()) {
      requestClose()
      return
    }

    if (!resolvedAiAgentReady) return

    if (aiPromptTargetId) queueAiPrompt(text, references, aiPromptTargetId)
    else queueAiPrompt(text, references)
    requestOpenAiChat()
    requestClose()
  }

  return (
    <Dialog
      open
      modal="trap-focus"
      onOpenChange={(nextOpen) => {
        if (!nextOpen) requestClose()
      }}
    >
      <DialogBackdrop
        className="fixed inset-0 z-[999] bg-[var(--shadow-dialog)]"
        onClick={requestClose}
      />
      <DialogContent
        data-command-palette="true"
        finalFocus={() => finalFocusRef.current}
        className={cn(
          'fixed left-1/2 top-[15vh] z-[1000] flex max-h-[440px] w-[520px] max-w-[90vw] -translate-x-1/2 flex-col self-start overflow-hidden rounded-xl border border-[var(--border-dialog)] bg-popover shadow-[0_8px_32px_var(--shadow-dialog)]',
          aiMode && 'min-h-[220px]',
        )}
      >
        <DialogTitle className="sr-only">{placeholder}</DialogTitle>
        {aiMode ? (
          <CommandPaletteAiMode
            entries={entries}
            value={aiValue}
            claudeCodeReady={claudeCodeReady}
            aiAgentReady={resolvedAiAgentReady}
            aiAgentLabel={aiAgentLabel}
            inputRef={aiInputRef}
            onChange={handleAiValueChange}
            onSubmit={handleSubmitAiPrompt}
          />
        ) : (
          <>
            <Command
              controller={controller}
              value={highlightedId}
              onValueChange={handleValueChange}
              query={query}
              onQueryChange={(nextQuery) => handleQueryChange(nextQuery)}
              filter={false}
              loop={false}
              onAction={handleAction}
              className="flex min-h-0 flex-col"
            >
              <CommandPaletteInput
                inputRef={inputRef}
                placeholder={placeholder}
                onQueryChange={handleQueryChange}
                onEscape={requestClose}
              />
              <CommandPaletteResults
                groups={groups}
                listRef={listRef}
                emptyText={t('command.noMatches')}
                locale={locale}
                onHover={handleHover}
              />
            </Command>
            <CommandPaletteFooter aiMode={false} aiAgentLabel={aiAgentLabel} footerText={footerText} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
