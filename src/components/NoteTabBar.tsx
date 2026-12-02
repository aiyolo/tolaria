import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { Tabs, TabsList, TabsTab } from '@ui-sdk/react/tabs'
import { Button } from '@/components/ui/button'
import { translate, type AppLocale } from '../lib/i18n'
import type { Tab } from '../hooks/useTabManagement'

interface NoteTabBarProps {
  tabs: Tab[]
  activeTabPath: string | null
  onSelectTab: (path: string) => void
  onCloseTab: (path: string) => void
  onReturnToSearch?: () => void
  returnToSearchLabel?: string
  locale?: AppLocale
}

export function NoteTabBar({ tabs, activeTabPath, onSelectTab, onCloseTab, onReturnToSearch, returnToSearchLabel, locale = 'en' }: NoteTabBarProps) {
  if (!activeTabPath || tabs.length === 0) return null

  return (
    <div className="note-tab-bar flex h-9 min-w-0 shrink-0 items-center gap-1 border-b border-border/60 bg-[var(--sidebar)] pr-1" data-testid="note-tab-bar">
      <Tabs
        className="min-w-0"
        value={activeTabPath}
        onValueChange={(value) => {
          if (value) onSelectTab(value)
        }}
      >
        <TabsList
          aria-label={translate(locale, 'tabs.openNotes')}
          className="flex h-9 min-w-0 items-stretch overflow-x-auto [scrollbar-width:thin]"
        >
          {tabs.map((tab) => (
            <TabsTab
              key={tab.entry.path}
              value={tab.entry.path}
              className="group flex h-9 max-w-56 shrink-0 items-center gap-1.5 border-r border-border/60 px-3 text-xs font-medium text-muted-foreground data-[selected]:bg-[var(--surface-editor)] data-[selected]:text-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
              title={tab.entry.title}
              // Browser-style: a middle click closes the tab under the pointer.
              onMouseDown={(event) => {
                if (event.button === 1) event.preventDefault()
              }}
              onAuxClick={(event) => {
                if (event.button !== 1) return
                event.preventDefault()
                onCloseTab(tab.entry.path)
              }}
            >
              <span className="truncate">{tab.entry.title}</span>
            </TabsTab>
          ))}
        </TabsList>
      </Tabs>
      <Button
        variant="ghost"
        size="icon-xs"
        className="shrink-0 text-muted-foreground hover:text-foreground"
        aria-label={translate(locale, 'tabs.close')}
        title={translate(locale, 'tabs.close')}
        onClick={() => onCloseTab(activeTabPath)}
      >
        <X size={14} />
      </Button>
      {onReturnToSearch && returnToSearchLabel && (
        <Button
          variant="ghost"
          size="xs"
          className="ml-auto shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
          aria-label={returnToSearchLabel}
          onClick={onReturnToSearch}
        >
          <MagnifyingGlass size={13} />
          <span className="hidden sm:inline">{returnToSearchLabel}</span>
        </Button>
      )}
    </div>
  )
}
